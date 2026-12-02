'use strict';

// Display a message on the page
const showMessage = (text, type = 'error') => {
    const message = document.querySelector('#message');

    if (message) {
        message.textContent = text;
        message.className = `message show ${type}`;
    }
};

// REGISTER
const registerForm = document.querySelector('#registerForm');

if (registerForm) {
    registerForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const username = document.querySelector('#username').value.trim();
        const email = document.querySelector('#email').value.trim();
        const password = document.querySelector('#password').value;

        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message);
            }

            alert(data.message);
            window.location.href = '/login.html';

        } catch (error) {
            showMessage(error.message || 'Registration failed.');
        }
    });
}

// LOGIN
const loginForm = document.querySelector('#loginForm');

if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const username = document.querySelector('#username').value.trim();
        const password = document.querySelector('#password').value;

        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message);
            }

            window.location.href = '/dashboard';

        } catch (error) {
            showMessage(error.message || 'Login failed.');
        }
    });
}

// LOAD DASHBOARD ACCOUNT DETAILS
if (document.querySelector('#dashboardName')) {
    fetch('/api/auth/me')
        .then(response => {
            if (!response.ok) {
                throw new Error('Please log in again.');
            }

            return response.json();
        })
        .then(user => {
            document.querySelector('#dashboardName').textContent = user.username;
            document.querySelector('#dashboardEmail').textContent = user.email;
        })
        .catch(() => {
            window.location.href = '/login.html';
        });
}

// TEST PROTECTED ROUTE
const protectedButton = document.querySelector('#protectedButton');

if (protectedButton) {
    protectedButton.addEventListener('click', async () => {
        try {
            const response = await fetch('/api/protected/check');
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message);
            }

            showMessage(data.message, 'success');
        } catch (error) {
            showMessage(error.message || 'Protected route test failed.');
        }
    });
}

// LOGOUT
const logoutButton = document.querySelector('#logout');

if (logoutButton) {
    logoutButton.addEventListener('click', async () => {
        try {
            await fetch('/api/auth/logout', { method: 'POST' });
        } finally {
            window.location.href = '/login.html';
        }
    });
}

// SHOW / HIDE PASSWORD
document.querySelectorAll('[data-toggle]').forEach(button => {
    button.addEventListener('click', () => {
        const input = document.getElementById(button.dataset.toggle);

        if (!input) return;

        if (input.type === 'password') {
            input.type = 'text';
            button.textContent = 'Hide';
        } else {
            input.type = 'password';
            button.textContent = 'Show';
        }
    });
});
