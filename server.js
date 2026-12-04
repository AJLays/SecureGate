
'use strict';

const express = require('express');
const mysql = require('mysql2/promise');
const crypto = require('crypto');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Connect to TiDB
const db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 4000,
    ssl: process.env.DB_SSL === 'true'
        ? { rejectUnauthorized: true }
        : undefined
});

app.use(express.json());

// Sessions and login attempt settings
const sessions = new Map();
const loginAttempts = new Map();

const MAX_ATTEMPTS = 3;
const LOCK_TIME = 5 * 60 * 1000; // 5 minutes

// Read the session cookie
app.use((req, res, next) => {
    req.cookies = {};

    const cookies = req.headers.cookie || '';

    cookies.split(';').forEach(cookie => {
        const parts = cookie.trim().split('=');
        const name = parts.shift();
        const value = parts.join('=');

        if (name) {
            req.cookies[name] = decodeURIComponent(value || '');
        }
    });

    next();
});

// Hash a password before saving it
const hashPassword = (password) => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');

    return `${salt}:${hash}`;
};

// Compare login password with saved hash
const checkPassword = (password, savedPassword) => {
    if (!savedPassword || !savedPassword.includes(':')) {
        return false;
    }

    const [salt, savedHash] = savedPassword.split(':');

    if (!salt || !savedHash || !/^[a-f0-9]{128}$/i.test(savedHash)) {
        return false;
    }

    const hash = crypto.scryptSync(password, salt, 64);
    const originalHash = Buffer.from(savedHash, 'hex');

    return crypto.timingSafeEqual(hash, originalHash);
};

// Protect pages that require login
const requireAuth = (req, res, next) => {
    const user = sessions.get(req.cookies.session);

    if (!user) {
        return res.redirect('/login.html');
    }

    req.user = user;
    next();
};

// Welcome page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Register a new account
app.post('/api/auth/register', async (req, res) => {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
        return res.status(400).json({
            message: 'Please fill in all fields.'
        });
    }

    if (username.trim().length < 3) {
        return res.status(400).json({
            message: 'Username must be at least 3 characters.'
        });
    }

    if (password.length < 8) {
        return res.status(400).json({
            message: 'Password must be at least 8 characters.'
        });
    }

    try {
        const cleanUsername = username.trim();
        const cleanEmail = email.trim().toLowerCase();

        const [existingUsers] = await db.query(
            'SELECT id FROM users WHERE username = ? OR email = ?',
            [cleanUsername, cleanEmail]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({
                message: 'Username or email already exists.'
            });
        }

        const passwordHash = hashPassword(password);

        await db.query(
            'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
            [cleanUsername, cleanEmail, passwordHash]
        );

        return res.status(201).json({
            message: 'Account created successfully.'
        });

    } catch (error) {
        console.error('Registration error:', error.message);

        return res.status(500).json({
            message: 'Registration failed. Please try again.'
        });
    }
});

// Log in to an existing account
app.post('/api/auth/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({
            message: 'Enter your username/email and password.'
        });
    }

    try {
        const identifier = username.trim();
        const normalizedIdentifier = identifier.toLowerCase();

        const [users] = await db.query(
            'SELECT id, username, email, password_hash FROM users WHERE username = ? OR email = ?',
            [identifier, normalizedIdentifier]
        );

        // Use the account ID so username and email share the same limit
        const attemptKey = users.length > 0
            ? `user:${users[0].id}`
            : `unknown:${normalizedIdentifier}`;

        let attempt = loginAttempts.get(attemptKey);

        // Check whether the account is locked
        if (attempt && attempt.lockUntil) {
            if (Date.now() < attempt.lockUntil) {
                const minutes = Math.ceil(
                    (attempt.lockUntil - Date.now()) / 60000
                );

                return res.status(403).json({
                    message: `Account locked. Try again in ${minutes} minute(s).`
                });
            }

            // Lock period has expired
            loginAttempts.delete(attemptKey);
            attempt = null;
        }

        // Check username/email and password
        if (
            users.length === 0 ||
            !checkPassword(password, users[0].password_hash)
        ) {
            if (!attempt) {
                attempt = {
                    count: 0,
                    lockUntil: null
                };
            }

            attempt.count++;

            // Lock after 3 failed attempts
            if (attempt.count >= MAX_ATTEMPTS) {
                attempt.lockUntil = Date.now() + LOCK_TIME;
                loginAttempts.set(attemptKey, attempt);

                return res.status(403).json({
                    message: 'Too many failed attempts. Account locked for 5 minutes.'
                });
            }

            loginAttempts.set(attemptKey, attempt);

            return res.status(401).json({
                message: `Invalid username/email or password. ${MAX_ATTEMPTS - attempt.count} attempt(s) remaining.`
            });
        }

        // Reset failed attempts after successful login
        loginAttempts.delete(attemptKey);

        const user = {
            id: users[0].id,
            username: users[0].username,
            email: users[0].email
        };

        const token = crypto.randomBytes(32).toString('hex');
        sessions.set(token, user);

        res.cookie('session', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            path: '/',
            maxAge: 8 * 60 * 60 * 1000
        });

        return res.json({
            message: 'Login successful.'
        });

    } catch (error) {
        console.error('Login error:', error.message);

        return res.status(500).json({
            message: 'Login failed. Please try again.'
        });
    }
});

// Get the currently logged-in user
app.get('/api/auth/me', (req, res) => {
    const user = sessions.get(req.cookies.session);

    if (!user) {
        return res.status(401).json({
            message: 'Not logged in.'
        });
    }

    res.json(user);
});

// Example protected API route
app.get('/api/protected/check', requireAuth, (req, res) => {
    res.json({
        message: 'Protected route works.',
        username: req.user.username
    });
});

// Dashboard pages
app.get('/dashboard', requireAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/dashboard.html', requireAuth, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// Log out
app.post('/api/auth/logout', (req, res) => {
    sessions.delete(req.cookies.session);

    res.clearCookie('session', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/'
    });

    res.json({
        message: 'Logged out successfully.'
    });
});

// Check the server and database
app.get('/api/health', async (req, res) => {
    try {
        await db.query('SELECT 1');

        res.json({
            message: 'SecureGate and TiDB are running.'
        });
    } catch (error) {
        res.status(500).json({
            message: 'Database connection failed.'
        });
    }
});

// Serve public files after protected page routes
app.use(express.static(path.join(__dirname, 'public')));

// Start only after TiDB connection succeeds
const startServer = async () => {
    try {
        await db.query('SELECT 1');
        console.log('TiDB connected successfully!');

        app.listen(PORT, () => {
            console.log(`SecureGate running at http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error('Database connection failed:', error.message);
        process.exit(1);
    }
};

startServer();
