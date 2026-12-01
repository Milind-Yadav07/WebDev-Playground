export function createRateLimiter({ windowMs, max, message }) {
    const hits = new Map();
    setInterval(() => hits.clear(), windowMs).unref();

    return (req, res, next) => {
        const key = req.ip || req.socket.remoteAddress || 'unknown';
        const current = (hits.get(key) || 0) + 1;
        hits.set(key, current);
        if (current > max) {
            return res.status(429).json({ error: message });
        }
        next();
    };
}

export const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: 'Too many authentication attempts. Please try again in 15 minutes.'
});

export const compileRateLimiter = createRateLimiter({
    windowMs: 1 * 60 * 1000,
    max: 35,
    message: 'Too many code executions. Please wait a moment before running again.'
});
