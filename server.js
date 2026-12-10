
const http = require('http');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { randomUUID } = require('crypto');

const PORT = 3000;
const FILE = path.join(__dirname, 'students.json');
const PUBLIC = path.join(__dirname, 'public');

const eventEmitter = new EventEmitter();

// Custom events
eventEmitter.on('studentAdded', student => {
    console.log('Student Added:', student.name);
});

eventEmitter.on('studentUpdated', student => {
    console.log('Student Updated:', student.name);
});

eventEmitter.on('studentDeleted', id => {
    console.log('Student Deleted. ID:', id);
});

// Asynchronously read student records
async function readStudents() {
    try {
        const data = await fs.promises.readFile(FILE, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        if (err.code === 'ENOENT') {
            await fs.promises.writeFile(FILE, '[]');
            return [];
        }
        throw err;
    }
}

// Asynchronously write student records
async function writeStudents(students) {
    await fs.promises.writeFile(
        FILE,
        JSON.stringify(students, null, 2)
    );
}

// Serialize operations on the JSON file
let operations = Promise.resolve();

function withRecords(callback) {
    const task = operations.then(async () => {
        const students = await readStudents();
        return callback(students);
    });

    operations = task.catch(() => {});
    return task;
}

// Read request body
function getBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';

        req.on('data', chunk => {
            body += chunk;

            if (body.length > 100000) {
                reject(new Error('Request body too large'));
                req.destroy();
            }
        });

        req.on('end', () => {
            try {
                resolve(JSON.parse(body || '{}'));
            } catch {
                reject(new Error('Invalid JSON data'));
            }
        });

        req.on('error', reject);
    });
}

// Send JSON response
function sendJSON(res, status, data) {
    res.writeHead(status, {
        'Content-Type': 'application/json'
    });
    res.end(JSON.stringify(data));
}

// HTTP server
const server = http.createServer(async (req, res) => {

    const url = new URL(req.url, `http://${req.headers.host}`);

    try {

        // Serve frontend webpage
        if (req.method === 'GET' && url.pathname === '/') {
            const html = await fs.promises.readFile(
                path.join(PUBLIC, 'index.html')
            );
            res.writeHead(200, {
                'Content-Type': 'text/html'
            });
            return res.end(html);
        }

        // Serve CSS and JavaScript
        if (req.method === 'GET' &&
            ['/style.css', '/script.js'].includes(url.pathname)) {

            const filename = path.join(
                PUBLIC,
                path.basename(url.pathname)
            );

            const content = await fs.promises.readFile(filename);

            res.writeHead(200, {
                'Content-Type':
                    url.pathname.endsWith('.css')
                    ? 'text/css'
                    : 'text/javascript'
            });

            return res.end(content);
        }

        // GET - Retrieve all students
        if (req.method === 'GET' &&
            url.pathname === '/students') {

            const students = await withRecords(
                records => records
            );

            return sendJSON(res, 200, {
                message: 'Student records retrieved successfully',
                students
            });
        }

        // POST - Add a student
        if (req.method === 'POST' &&
            url.pathname === '/students') {

            const body = await getBody(req);

            if (!body.name?.trim() ||
                !body.age ||
                Number(body.age) <= 0 ||
                !body.course?.trim()) {
                return sendJSON(res, 400, {
                    message: 'Please enter valid student details'
                });
            }

            const student = {
                id: randomUUID(),
                name: body.name.trim(),
                age: Number(body.age),
                course: body.course.trim()
            };

            await withRecords(async students => {
                students.push(student);
                await writeStudents(students);
            });

            eventEmitter.emit('studentAdded', student);

            return sendJSON(res, 201, {
                message: 'Student added successfully',
                student
            });
        }

        // PUT - Update a student
        if (req.method === 'PUT' &&
            url.pathname.startsWith('/students/')) {

            const id = url.pathname.split('/')[2];
            const body = await getBody(req);

            const student = await withRecords(async students => {
                const index = students.findIndex(s => s.id === id);

                if (index === -1) return null;

                if (!body.name?.trim() ||
                    !body.age ||
                    Number(body.age) <= 0 ||
                    !body.course?.trim()) {
                    return 'invalid';
                }

                students[index] = {
                    ...students[index],
                    name: body.name.trim(),
                    age: Number(body.age),
                    course: body.course.trim()
                };

                await writeStudents(students);
                return students[index];
            });

            if (student === null) {
                return sendJSON(res, 404, {
                    message: 'Student not found'
                });
            }

            if (student === 'invalid') {
                return sendJSON(res, 400, {
                    message: 'Please enter valid student details'
                });
            }

            eventEmitter.emit('studentUpdated', student);

            return sendJSON(res, 200, {
                message: 'Student updated successfully',
                student
            });
        }

        // DELETE - Delete a student
        if (req.method === 'DELETE' &&
            url.pathname.startsWith('/students/')) {

            const id = url.pathname.split('/')[2];

            const deleted = await withRecords(async students => {
                const index = students.findIndex(s => s.id === id);

                if (index === -1) return false;

                students.splice(index, 1);
                await writeStudents(students);
                return true;
            });

            if (!deleted) {
                return sendJSON(res, 404, {
                    message: 'Student not found'
                });
            }

            eventEmitter.emit('studentDeleted', id);

            return sendJSON(res, 200, {
                message: 'Student deleted successfully'
            });
        }

        sendJSON(res, 404, {
            message: 'Route not found'
        });

    } catch (error) {
        console.error(error);

        if (!res.headersSent) {
            sendJSON(res, 500, {
                message: 'Server error'
            });
        }
    }
});

// Start server
server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
