
const form = document.getElementById('studentForm');
const table = document.getElementById('studentTable');
const message = document.getElementById('message');

const nameInput = document.getElementById('name');
const ageInput = document.getElementById('age');
const courseInput = document.getElementById('course');

const submitBtn = document.getElementById('submitBtn');
const cancelBtn = document.getElementById('cancelBtn');
const formTitle = document.getElementById('formTitle');

const API_URL = '/students';

let editId = null;

// Display messages
function showMessage(text, success = true) {
    message.textContent = text;
    message.style.color = success ? 'green' : 'red';
}

// Escape HTML before displaying student data
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}

// Fetch and display all students
async function fetchStudents() {
    try {
        const response = await fetch(API_URL);
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message);
        }

        const students = data.students;

        table.innerHTML = '';

        if (students.length === 0) {
            table.innerHTML = `
                <tr>
                    <td colspan="5">No student records found</td>
                </tr>`;
            return;
        }

        students.forEach((student, index) => {

            const row = document.createElement('tr');

            row.innerHTML = `
                <td>${index + 1}</td>
                <td>${escapeHTML(student.name)}</td>
                <td>${escapeHTML(student.age)}</td>
                <td>${escapeHTML(student.course)}</td>
                <td>
                    <button class="edit"
                        data-action="edit"
                        data-id="${escapeHTML(student.id)}">
                        Edit
                    </button>

                    <button class="delete"
                        data-action="delete"
                        data-id="${escapeHTML(student.id)}">
                        Delete
                    </button>
                </td>
            `;

            table.appendChild(row);
        });

    } catch (error) {
        showMessage(error.message, false);
    }
}

// Add or update student
form.addEventListener('submit', async function(e) {
    e.preventDefault();

    const student = {
        name: nameInput.value.trim(),
        age: Number(ageInput.value),
        course: courseInput.value.trim()
    };

    try {
        const response = await fetch(
            editId ? `${API_URL}/${encodeURIComponent(editId)}` : API_URL,
            {
                method: editId ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(student)
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message);
        }

        showMessage(data.message);

        form.reset();
        resetForm();

        await fetchStudents();

    } catch (error) {
        showMessage(error.message, false);
    }
});

// Edit and delete buttons
table.addEventListener('click', async function(e) {

    const button = e.target.closest('button[data-action]');

    if (!button) return;

    const id = button.dataset.id;
    const action = button.dataset.action;

    if (action === 'edit') {

        try {
            const response = await fetch(API_URL);
            const data = await response.json();

            const student = data.students.find(s => s.id === id);

            if (!student) {
                throw new Error('Student not found');
            }

            nameInput.value = student.name;
            ageInput.value = student.age;
            courseInput.value = student.course;

            editId = id;

            formTitle.textContent = 'Update Student';
            submitBtn.textContent = 'Update Student';
            cancelBtn.hidden = false;

            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });

        } catch (error) {
            showMessage(error.message, false);
        }
    }

    if (action === 'delete') {

        if (!confirm('Are you sure you want to delete this student?')) {
            return;
        }

        try {
            const response = await fetch(
                `${API_URL}/${encodeURIComponent(id)}`,
                { method: 'DELETE' }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message);
            }

            showMessage(data.message);

            if (editId === id) {
                resetForm();
                form.reset();
            }

            await fetchStudents();

        } catch (error) {
            showMessage(error.message, false);
        }
    }
});

// Reset form after editing
function resetForm() {
    editId = null;
    formTitle.textContent = 'Add Student';
    submitBtn.textContent = 'Add Student';
    cancelBtn.hidden = true;
}

// Cancel edit
cancelBtn.addEventListener('click', function() {
    form.reset();
    resetForm();
    showMessage('Edit cancelled');
});

// Load students when webpage opens
fetchStudents();
