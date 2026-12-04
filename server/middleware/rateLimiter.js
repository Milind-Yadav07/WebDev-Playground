export function createRateLimiter({ windowMs, max, message, skipSuccessfulRequests = false }) {
    const hits = new Map();

    // Periodically prune expired entries so idle IPs do not linger in memory
    setInterval(() => {
        const cutoff = Date.now() - windowMs;
        for (const [key, timestamps] of hits.entries()) {
            const recent = timestamps.filter((ts) => ts > cutoff);
            if (recent.length === 0) {
                hits.delete(key);
            } else {
                hits.set(key, recent);
            }
        }
    }, Math.min(windowMs, 5 * 60 * 1000)).unref();

    return (req, res, next) => {
        const key = req.ip || req.socket.remoteAddress || 'unknown';
        const now = Date.now();
        const cutoff = now - windowMs;

        const recent = (hits.get(key) || []).filter((ts) => ts > cutoff);

        if (recent.length >= max) {
            const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
            res.setHeader('Retry-After', String(retryAfterSec));
            hits.set(key, recent);
            return res.status(429).json({ error: message });
        }

        recent.push(now);
        hits.set(key, recent);

        if (skipSuccessfulRequests) {
            res.on('finish', () => {
                if (res.statusCode < 400) {
                    const current = hits.get(key);
                    if (!current) return;
                    const idx = current.lastIndexOf(now);
                    if (idx !== -1) {
                        current.splice(idx, 1);
                    }
                    if (current.length === 0) {
                        hits.delete(key);
                    }
                }
            });
        }

        next();
    };
}

export const loginRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    skipSuccessfulRequests: true,
    message: 'Too many failed login attempts. Please try again in 15 minutes.'
});

export const registerRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: 'Too many registration attempts. Please try again in 15 minutes.'
});

export const authRateLimiter = loginRateLimiter;

export const forgotPasswordRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Too many OTP requests. Please try again in 15 minutes.'
});

export const resetPasswordRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 20,
    message: 'Too many password reset attempts. Please try again in 15 minutes.'
});

export const compileRateLimiter = createRateLimiter({
    windowMs: 1 * 60 * 1000,
    max: 35,
    message: 'Too many code executions. Please wait a moment before running again.'
});
