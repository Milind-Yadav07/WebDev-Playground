import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';

import { createCorsValidator } from './config/cors.js';
import { connectDatabase } from './config/db.js';
import { getJwtSecret } from './middleware/authMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import snippetRoutes from './routes/snippetRoutes.js';
import compileRoutes from './routes/compileRoutes.js';

// Fail fast in production if JWT_SECRET is missing
getJwtSecret();

const app = express();
const corsOriginValidator = createCorsValidator();

// Trust Render's reverse proxy for accurate client IP detection
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
});

app.use(cors({ origin: corsOriginValidator, credentials: true }));
app.use(express.json({ limit: '500kb' }));

// Health Check Endpoint for Render
app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

// Modular REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/snippets', snippetRoutes);
app.use('/api/compile', compileRoutes);

// HTTP Server
const server = http.createServer(app);

// Connect Database & Start Server
connectDatabase();

const PORT = process.env.PORT || 5000;
server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use. Stop the existing server process before starting a new one.`);
        process.exit(1);
    }
    throw err;
});
server.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
