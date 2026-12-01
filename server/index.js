import 'dotenv/config';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';

import { createCorsValidator } from './config/cors.js';
import { connectDatabase } from './config/db.js';
import { getJwtSecret } from './middleware/authMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import snippetRoutes from './routes/snippetRoutes.js';
import compileRoutes from './routes/compileRoutes.js';
import { registerSocketHandlers } from './socket/socketHandler.js';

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
app.use('/api/rooms', roomRoutes);
app.use('/api/snippets', snippetRoutes);
app.use('/api/compile', compileRoutes);

// HTTP + Socket.IO Server
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: corsOriginValidator,
        methods: ['GET', 'POST'],
        credentials: true
    }
});

// Expose Socket.IO instance to controllers (e.g., room lock & delete broadcasts)
app.set('io', io);
registerSocketHandlers(io);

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

