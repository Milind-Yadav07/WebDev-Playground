const parseAllowedOrigins = () => {
    const raw = process.env.ALLOWED_ORIGIN || 'http://localhost:5173';
    const origins = new Set([
        'http://localhost:5173',
        'http://127.0.0.1:5173'
    ]);

    raw.split(',').forEach((entry) => {
        const cleaned = entry.trim().replace(/\/+$/, '');
        if (!cleaned) return;
        origins.add(cleaned);

        if (cleaned.endsWith('.web.app')) {
            origins.add(cleaned.replace(/\.web\.app$/, '.firebaseapp.com'));
        } else if (cleaned.endsWith('.firebaseapp.com')) {
            origins.add(cleaned.replace(/\.firebaseapp\.com$/, '.web.app'));
        }
    });

    return Array.from(origins);
};

export function createCorsValidator() {
    const allowedOrigins = parseAllowedOrigins();

    return (origin, callback) => {
        // Allow server-to-server / health-check requests with no Origin header
        if (!origin) return callback(null, true);
        const normalizedOrigin = origin.replace(/\/+$/, '');
        if (allowedOrigins.includes(normalizedOrigin) || allowedOrigins.includes('*')) {
            return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
    };
}
