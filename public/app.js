
'use strict';

// Show messages 
const showMessage = (text, type = 'error') => {
    const message = document.querySelector('#message');

    if (message) {
        message.textContent = text;
        message.className = `message show ${type}`;
    }
};

// REGISTER (Register is good)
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
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, email, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message);
            }

            alert('Account created successfully!');
            window.location.href = '/login.html';

        } catch (error) {
            showMessage(error.message);
        }
    });
}

// LOGIN (Can't login)
const loginForm = document.querySelector('#loginForm');

if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        const username = document.querySelector('#username').value.trim();
        const password = document.querySelector('#password').value;

        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message);
            }

            window.location.href = '/dashboard';

        } catch (error) {
            showMessage(error.message);
        }
    });
}

// DASHBOARD
if (document.querySelector('#dashboardName')) {
    fetch('/api/auth/me')
        .then(response => {
            if (!response.ok) {
                throw new Error('Please log in again.');
            }

            return response.json();
        })
        .then(data => {
            document.querySelector('#dashboardName').textContent =
                data.username;

            const email = document.querySelector('#dashboardEmail');

            if (email) {
                email.textContent = data.email || '';
            }
        })
        .catch(() => {
            window.location.href = '/login.html';
        });
}

// LOGOUT
const logoutButton = document.querySelector('#logout');

if (logoutButton) {
    logoutButton.addEventListener('click', async () => {
        await fetch('/api/auth/logout', {
            method: 'POST'
        });

        window.location.href = '/login.html';
    });
}

// SHOW / HIDE PASSWORD
document.querySelectorAll('[data-toggle]').forEach(button => {
    button.addEventListener('click', () => {
        const input = document.getElementById(button.dataset.toggle);

        if (input.type === 'password') {
            input.type = 'text';
            button.textContent = 'Hide';
        } else {
            input.type = 'password';
            button.textContent = 'Show';
        }
    });
});
