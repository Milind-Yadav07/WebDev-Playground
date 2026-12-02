import crypto from 'crypto';
import jwt from 'jsonwebtoken';

let cachedSecret = null;

export function getJwtSecret() {
    if (cachedSecret) return cachedSecret;
    const isProduction = process.env.NODE_ENV === 'production';

    if (isProduction && !process.env.JWT_SECRET) {
        console.error('CRITICAL: JWT_SECRET environment variable must be set in production.');
        process.exit(1);
    }

    cachedSecret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
    return cachedSecret;
}

export function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Access token required' });
    }

    jwt.verify(token, getJwtSecret(), (err, user) => {
        if (err || !user?.userId || !/^\d+$/.test(String(user.userId))) {
            return res.status(403).json({ error: 'Invalid or expired token' });
        }
        req.user = {
            userId: String(user.userId),
            email: user.email,
            username: user.username
        };
        next();
    });
}
