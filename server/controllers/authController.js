import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import UserModel from '../models/User.js';
import { getJwtSecret } from '../middleware/authMiddleware.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_USERNAME_LENGTH = 60;
const MIN_USERNAME_LENGTH = 2;
const MAX_PASSWORD_BYTES = 72;

function deriveDisplayName(email) {
    const localPart = String(email || '').split('@')[0].trim();
    return (localPart || 'user').slice(0, MAX_USERNAME_LENGTH);
}

function signAuthToken(user) {
    return jwt.sign(
        { userId: user.id, email: user.email, username: user.username },
        getJwtSecret(),
        { expiresIn: '7d' }
    );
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
        const token = signAuthToken(newUser);

        res.status(201).json({
            message: 'User registered successfully',
            token,
            user: {
                id: newUser.id,
                email: newUser.email,
                username: newUser.username,
                createdAt: newUser.createdAt
            }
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

        const token = signAuthToken(user);

        res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                username: user.username,
                createdAt: user.createdAt
            }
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
        res.json({
            id: user.id,
            email: user.email,
            username: user.username,
            createdAt: user.createdAt
        });
    } catch {
        res.status(500).json({ error: 'Server error' });
    }
}

export async function updateProfile(req, res) {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    try {
        if (!username || !email) {
            return res.status(400).json({ error: 'Display name and email are required' });
        }
        if (username.length < MIN_USERNAME_LENGTH || username.length > MAX_USERNAME_LENGTH) {
            return res.status(400).json({
                error: `Display name must be between ${MIN_USERNAME_LENGTH} and ${MAX_USERNAME_LENGTH} characters`
            });
        }
        if (email.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(email)) {
            return res.status(400).json({ error: 'Please enter a valid email address' });
        }

        const currentUser = await UserModel.findById(req.user.userId);
        if (!currentUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        const existingWithEmail = await UserModel.findByEmail(email);
        if (existingWithEmail && existingWithEmail.id !== currentUser.id) {
            return res.status(409).json({ error: 'This email is already associated with another account' });
        }

        const updatedUser = await UserModel.updateProfile(currentUser.id, { username, email });
        if (!updatedUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        const token = signAuthToken(updatedUser);

        res.json({
            message: 'Profile updated successfully',
            token,
            user: {
                id: updatedUser.id,
                email: updatedUser.email,
                username: updatedUser.username,
                createdAt: updatedUser.createdAt
            }
        });
    } catch (err) {
        if (err?.code === '23505') {
            return res.status(409).json({ error: 'This email is already associated with another account' });
        }
        console.error('Update profile error:', err.message);
        res.status(500).json({ error: 'Failed to update profile' });
    }
}

export async function changePassword(req, res) {
    const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';

    try {
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ error: 'Current password and new password are required' });
        }
        if (newPassword.trim().length === 0) {
            return res.status(400).json({ error: 'New password cannot be blank' });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'New password must be at least 6 characters long' });
        }
        if (Buffer.byteLength(currentPassword, 'utf8') > MAX_PASSWORD_BYTES) {
            return res.status(401).json({ error: 'Current password is incorrect' });
        }
        if (Buffer.byteLength(newPassword, 'utf8') > MAX_PASSWORD_BYTES) {
            return res.status(400).json({ error: 'New password must be at most 72 bytes long' });
        }
        if (currentPassword === newPassword) {
            return res.status(400).json({ error: 'New password must be different from your current password' });
        }

        const user = await UserModel.findByIdWithPassword(req.user.userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const isCurrentValid = await bcrypt.compare(currentPassword, user.password);
        if (!isCurrentValid) {
            return res.status(401).json({ error: 'Current password is incorrect' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await UserModel.updatePassword(user.id, hashedPassword);

        res.json({ message: 'Password updated successfully' });
    } catch (err) {
        console.error('Change password error:', err.message);
        res.status(500).json({ error: 'Failed to update password' });
    }
}

export async function deleteAccount(req, res) {
    try {
        const user = await UserModel.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        await UserModel.deleteById(user.id);
        res.json({ message: 'Account deleted successfully' });
    } catch (err) {
        console.error('Delete account error:', err.message);
        res.status(500).json({ error: 'Failed to delete account' });
    }
}
