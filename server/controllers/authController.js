import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import UserModel from '../models/User.js';
import PasswordResetOtpModel from '../models/PasswordResetOtp.js';
import { getJwtSecret } from '../middleware/authMiddleware.js';
import { sendPasswordResetOtpEmail } from '../services/brevoEmail.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_REGEX = /^\d{6}$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_USERNAME_LENGTH = 60;
const MIN_USERNAME_LENGTH = 2;
const MAX_PASSWORD_BYTES = 72;
const OTP_TTL_MINUTES = 10;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function hashOtp(email, otp) {
    return crypto
        .createHmac('sha256', getJwtSecret())
        .update(`${email.toLowerCase()}:${otp}`)
        .digest('hex');
}

function compareOtpHash(expectedHash, providedHash) {
    const a = Buffer.from(expectedHash, 'hex');
    const b = Buffer.from(providedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

function deriveDisplayName(email) {
    const localPart = String(email || '').split('@')[0].trim();
    return (localPart || 'user').slice(0, MAX_USERNAME_LENGTH);
}

export function signAuthToken(user) {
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
                hasPassword: true,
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

        if (!user.password) {
            return res.status(401).json({
                error: 'This account uses Google or GitHub sign-in. Continue with your provider or use Forgot password to set a password.'
            });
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
                hasPassword: true,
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
            hasPassword: user.hasPassword,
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
                hasPassword: updatedUser.hasPassword,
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
        if (!newPassword) {
            return res.status(400).json({ error: 'New password is required' });
        }
        if (newPassword.trim().length === 0) {
            return res.status(400).json({ error: 'New password cannot be blank' });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'New password must be at least 6 characters long' });
        }
        if (Buffer.byteLength(newPassword, 'utf8') > MAX_PASSWORD_BYTES) {
            return res.status(400).json({ error: 'New password must be at most 72 bytes long' });
        }

        const user = await UserModel.findByIdWithPassword(req.user.userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // If user already has a password, require and verify currentPassword
        if (user.password) {
            if (!currentPassword) {
                return res.status(400).json({ error: 'Current password is required' });
            }
            if (Buffer.byteLength(currentPassword, 'utf8') > MAX_PASSWORD_BYTES) {
                return res.status(401).json({ error: 'Current password is incorrect' });
            }
            if (currentPassword === newPassword) {
                return res.status(400).json({ error: 'New password must be different from your current password' });
            }
            const isCurrentValid = await bcrypt.compare(currentPassword, user.password);
            if (!isCurrentValid) {
                return res.status(401).json({ error: 'Current password is incorrect' });
            }
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        await UserModel.updatePassword(user.id, hashedPassword);

        res.json({
            message: user.password ? 'Password updated successfully' : 'Password set successfully',
            hasPassword: true
        });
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

export async function forgotPassword(req, res) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    try {
        if (!email) {
            return res.status(400).json({ error: 'Email address is required' });
        }
        if (email.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(email)) {
            return res.status(400).json({ error: 'Please enter a valid email address' });
        }

        const user = await UserModel.findByEmail(email);
        if (!user) {
            return res.status(404).json({
                error: 'No account is registered with this email address.',
                accountNotFound: true
            });
        }

        // Enforce 60-second resend cooldown to prevent email spam
        const latestOtp = await PasswordResetOtpModel.findLatestActiveByEmail(user.email);
        if (latestOtp) {
            const elapsedMs = Date.now() - new Date(latestOtp.createdAt).getTime();
            if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
                const retryAfterSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
                return res.status(429).json({
                    error: `Please wait ${retryAfterSec} seconds before requesting another OTP.`,
                    retryAfterSec
                });
            }
        }

        const otp = crypto.randomInt(100000, 1000000).toString();
        const otpHash = hashOtp(user.email, otp);
        const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

        const createdOtp = await PasswordResetOtpModel.create({
            userId: user.id,
            email: user.email,
            otpHash,
            expiresAt
        });

        try {
            await sendPasswordResetOtpEmail({
                toEmail: user.email,
                toName: user.username,
                otp,
                expiresInMinutes: OTP_TTL_MINUTES
            });
        } catch (mailErr) {
            // Remove the unsent OTP so the user isn't blocked by cooldown on retry
            await PasswordResetOtpModel.deleteById(createdOtp.id).catch(() => {});
            const status = mailErr.code === 'BREVO_NOT_CONFIGURED' ? 503 : 502;
            return res.status(status).json({
                error: mailErr.message || 'Failed to send OTP email. Please try again.'
            });
        }

        res.json({
            message: 'A 6-digit OTP has been sent to your email address.',
            expiresInMinutes: OTP_TTL_MINUTES,
            cooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000)
        });
    } catch (err) {
        console.error('Forgot password error:', err.message);
        res.status(500).json({ error: 'Could not process password reset request' });
    }
}

async function validateActiveOtpRecord(email, otp) {
    const record = await PasswordResetOtpModel.findLatestActiveByEmail(email);
    if (!record) {
        return { ok: false, status: 400, error: 'No active OTP found. Please request a new code.' };
    }

    if (new Date(record.expiresAt).getTime() <= Date.now()) {
        await PasswordResetOtpModel.deleteById(record.id).catch(() => {});
        return { ok: false, status: 400, error: 'This OTP has expired. Please request a new code.' };
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
        await PasswordResetOtpModel.deleteById(record.id).catch(() => {});
        return { ok: false, status: 429, error: 'Too many incorrect attempts. Please request a new OTP.' };
    }

    const providedHash = hashOtp(record.email, otp);
    if (!compareOtpHash(record.otpHash, providedHash)) {
        const nextAttempts = await PasswordResetOtpModel.incrementAttempts(record.id);
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
        if (remaining === 0) {
            await PasswordResetOtpModel.deleteById(record.id).catch(() => {});
            return { ok: false, status: 429, error: 'Too many incorrect attempts. Please request a new OTP.' };
        }
        return {
            ok: false,
            status: 400,
            error: `Invalid OTP code. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining.`
        };
    }

    return { ok: true, record };
}

export async function verifyResetOtp(req, res) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

    try {
        if (!email || !EMAIL_REGEX.test(email)) {
            return res.status(400).json({ error: 'Please enter a valid email address' });
        }
        if (!OTP_REGEX.test(otp)) {
            return res.status(400).json({ error: 'Please enter the 6-digit OTP code' });
        }

        const check = await validateActiveOtpRecord(email, otp);
        if (!check.ok) {
            return res.status(check.status).json({ error: check.error });
        }

        res.json({ verified: true, message: 'OTP verified. You can now set a new password.' });
    } catch (err) {
        console.error('Verify OTP error:', err.message);
        res.status(500).json({ error: 'Failed to verify OTP' });
    }
}

export async function resetPassword(req, res) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    try {
        if (!email || !EMAIL_REGEX.test(email)) {
            return res.status(400).json({ error: 'Please enter a valid email address' });
        }
        if (!OTP_REGEX.test(otp)) {
            return res.status(400).json({ error: 'Please enter a valid 6-digit OTP code' });
        }
        if (!newPassword || newPassword.trim().length === 0) {
            return res.status(400).json({ error: 'New password cannot be blank' });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters long' });
        }
        if (Buffer.byteLength(newPassword, 'utf8') > MAX_PASSWORD_BYTES) {
            return res.status(400).json({ error: 'Password must be at most 72 bytes long' });
        }

        const check = await validateActiveOtpRecord(email, otp);
        if (!check.ok) {
            return res.status(check.status).json({ error: check.error });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        const updated = await UserModel.updatePassword(check.record.userId, hashedPassword);
        if (!updated) {
            return res.status(404).json({ error: 'Account not found' });
        }

        await PasswordResetOtpModel.markUsed(check.record.id);

        res.json({ message: 'Password reset successfully! You can now sign in with your new password.' });
    } catch (err) {
        console.error('Reset password error:', err.message);
        res.status(500).json({ error: 'Failed to reset password' });
    }
}
