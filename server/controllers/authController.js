import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import UserModel from '../models/User.js';
import { getJwtSecret } from '../middleware/authMiddleware.js';

export async function register(req, res) {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    try {
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required' });
        }
        if (username.length < 3 || username.length > 30) {
            return res.status(400).json({ error: 'Username must be between 3 and 30 characters' });
        }
        if (password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long' });
        }

        const existingUser = await UserModel.findByUsername(username);
        if (existingUser) {
            return res.status(400).json({ error: 'Username already exists' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await UserModel.create({ username, password: hashedPassword });

        const token = jwt.sign(
            { userId: newUser.id, username: newUser.username },
            getJwtSecret(),
            { expiresIn: '7d' }
        );

        res.json({
            message: 'User registered successfully',
            token,
            user: { id: newUser.id, username: newUser.username }
        });
    } catch (err) {
        if (err?.code === '23505') {
            return res.status(400).json({ error: 'Username already exists' });
        }
        console.error('Registration error:', err.message);
        res.status(500).json({ error: 'Registration failed' });
    }
}

export async function login(req, res) {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    try {
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required' });
        }

        const user = await UserModel.findByUsername(username);
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const token = jwt.sign(
            { userId: user.id, username: user.username },
            getJwtSecret(),
            { expiresIn: '7d' }
        );

        res.json({
            token,
            user: { id: user.id, username: user.username }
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
        res.json({ id: user.id, username: user.username });
    } catch {
        res.status(500).json({ error: 'Server error' });
    }
}
