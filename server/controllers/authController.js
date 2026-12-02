import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import UserModel from '../models/User.js';
import { getJwtSecret } from '../middleware/authMiddleware.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_BYTES = 72;

function deriveDisplayName(email) {
    const localPart = String(email || '').split('@')[0].trim();
    return (localPart || 'user').slice(0, 60);
}

export async function register(req, res) {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    try {
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }
        if (email.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(email)) {
            return res.status(400).json({ error: 'Please enter a valid email address' });
        }
        if (password.trim().length === 0) {
            return res.status(400).json({ error: 'Password cannot be blank' });
        }
        if (password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long' });
        }
        if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
            return res.status(400).json({ error: 'Password must be at most 72 bytes long' });
        }

        const existingUser = await UserModel.findByEmail(email);
        if (existingUser) {
            return res.status(409).json({ error: 'An account with this email already exists' });
        }

        const username = deriveDisplayName(email);
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await UserModel.create({ email, username, password: hashedPassword });

        const token = jwt.sign(
            { userId: newUser.id, email: newUser.email, username: newUser.username },
            getJwtSecret(),
            { expiresIn: '7d' }
        );

        res.status(201).json({
            message: 'User registered successfully',
            token,
            user: { id: newUser.id, email: newUser.email, username: newUser.username }
        });
    } catch (err) {
        if (err?.code === '23505') {
            return res.status(409).json({ error: 'An account with this email already exists' });
        }
        console.error('Registration error:', err.message);
        res.status(500).json({ error: 'Registration failed' });
    }
}

export async function login(req, res) {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    try {
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }
        if (email.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(email)) {
            return res.status(400).json({ error: 'Please enter a valid email address' });
        }
        if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const user = await UserModel.findByEmail(email);
        if (!user) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        const token = jwt.sign(
            { userId: user.id, email: user.email, username: user.username },
            getJwtSecret(),
            { expiresIn: '7d' }
        );

        res.json({
            token,
            user: { id: user.id, email: user.email, username: user.username }
        });
    } catch (err) {
        console.error('Login error:', err.message);
        res.status(500).json({ error: 'Login failed' });
    }
}

export async function getMe(req, res) {
    try {
        const user = await UserModel.findById(req.user.userId);
        if (!user) return res.status(404).json({ error: 'User not found' });
        res.json({ id: user.id, email: user.email, username: user.username });
    } catch {
        res.status(500).json({ error: 'Server error' });
    }
}
