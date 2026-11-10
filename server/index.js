import express from 'express';
import http from 'http';
import crypto from 'crypto';
import { Server } from 'socket.io';
import cors from 'cors';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { SystemMessage, HumanMessage, AIMessage } from "@langchain/core/messages";

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';

// Build allowed origins list (supports comma-separated origins and automatically pairs Firebase .web.app / .firebaseapp.com)
const parseAllowedOrigins = () => {
    const raw = process.env.ALLOWED_ORIGIN || "http://localhost:5173";
    const origins = new Set();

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

const allowedOrigins = parseAllowedOrigins();

const corsOriginValidator = (origin, callback) => {
    // Allow server-to-server / health-check requests with no Origin header
    if (!origin) return callback(null, true);
    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (allowedOrigins.includes(normalizedOrigin) || allowedOrigins.includes('*')) {
        return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
};

const app = express();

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

app.use(cors({
    origin: corsOriginValidator,
    credentials: true
}));
app.use(express.json({ limit: '500kb' }));

// Simple in-memory rate limiter to protect Auth and Gemini AI endpoints
const createRateLimiter = ({ windowMs, max, message }) => {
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
};

const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: 'Too many authentication attempts. Please try again in 15 minutes.'
});

const aiRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 40,
    message: 'AI request rate limit exceeded. Please wait a few minutes before trying again.'
});

// Health Check Endpoint for Render
app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
    console.error('CRITICAL: MONGODB_URI environment variable is not set.');
    if (isProduction) process.exit(1);
} else {
    mongoose.connect(MONGODB_URI)
        .then(() => console.log('MongoDB connected successfully'))
        .catch((err) => console.error('MongoDB connection error:', err.message));
}

// User Schema
const userSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);

// Chat Schema (scoped per authenticated user)
const chatSchema = new mongoose.Schema({
    userId: { type: String, required: true, index: true },
    title: String,
    messages: Array,
    updatedAt: { type: Date, default: Date.now }
});

const Chat = mongoose.model('Chat', chatSchema);

// Room Schema
const roomSchema = new mongoose.Schema({
    roomId: { type: String, required: true, unique: true },
    adminId: String, // Maps to User._id in secure authentication system
    createdAt: { type: Date, default: Date.now }
});

const Room = mongoose.model('Room', roomSchema);

// Authentication Middleware
if (isProduction && !process.env.JWT_SECRET) {
    console.error('CRITICAL: JWT_SECRET environment variable must be set in production.');
    process.exit(1);
}
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) return res.status(401).json({ error: 'Access token required' });
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid or expired token' });
        req.user = user;
        next();
    });
}

// Authentication Endpoints
app.post('/api/auth/register', authRateLimiter, async (req, res) => {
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
        
        const existingUser = await User.findOne({ username });
        if (existingUser) {
            return res.status(400).json({ error: 'Username already exists' });
        }
        
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ username, password: hashedPassword });
        await newUser.save();
        
        const token = jwt.sign({ userId: String(newUser._id), username: newUser.username }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ 
            message: 'User registered successfully', 
            token, 
            user: { id: String(newUser._id), username: newUser.username } 
        });
    } catch (err) {
        console.error("Registration error:", err.message);
        res.status(500).json({ error: 'Registration failed' });
    }
});

app.post('/api/auth/login', authRateLimiter, async (req, res) => {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    try {
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required' });
        }
        
        const user = await User.findOne({ username });
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const token = jwt.sign({ userId: String(user._id), username: user.username }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ 
            token, 
            user: { id: String(user._id), username: user.username } 
        });
    } catch (err) {
        console.error("Login error:", err.message);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Verification endpoint for current user session
app.get('/api/auth/me', authenticateToken, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select('-password');
        if (!user) return res.status(404).json({ error: 'User not found' });
        res.json({ id: String(user._id), username: user.username });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

// API Endpoints for Chat History (Protected & Scoped per User)
app.get('/api/chats', authenticateToken, async (req, res) => {
    try {
        const chats = await Chat.find({ userId: req.user.userId }).sort({ updatedAt: -1 });
        res.json(chats);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch chats' });
    }
});

app.post('/api/chats', authenticateToken, async (req, res) => {
    const { id, title, messages } = req.body;
    try {
        if (id) {
            const updatedChat = await Chat.findOneAndUpdate(
                { _id: id, userId: req.user.userId }, 
                { title, messages, updatedAt: Date.now() }, 
                { new: true }
            );
            if (!updatedChat) {
                return res.status(404).json({ error: 'Chat not found' });
            }
            return res.json(updatedChat);
        } else {
            const newChat = new Chat({ userId: req.user.userId, title, messages });
            const savedChat = await newChat.save();
            return res.json(savedChat);
        }
    } catch (err) {
        res.status(500).json({ error: 'Failed to save chat' });
    }
});

app.delete('/api/chats/:id', authenticateToken, async (req, res) => {
    try {
        const deleted = await Chat.findOneAndDelete({ _id: req.params.id, userId: req.user.userId });
        if (!deleted) {
            return res.status(404).json({ error: 'Chat not found' });
        }
        res.json({ message: 'Chat deleted' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete chat' });
    }
});

// API Endpoints for Rooms
app.post('/api/rooms', authenticateToken, async (req, res) => {
    const roomId = typeof req.body.roomId === 'string' ? req.body.roomId.trim() : '';
    if (!roomId || !/^[a-zA-Z0-9_-]{4,32}$/.test(roomId)) {
        return res.status(400).json({ error: 'Invalid room ID format' });
    }
    try {
        const newRoom = new Room({ roomId, adminId: req.user.userId });
        await newRoom.save();
        res.json({ message: 'Room created successfully', roomId });
    } catch (err) {
        console.error("Create room error:", err.message);
        res.status(500).json({ error: 'Failed to create room' });
    }
});

app.get('/api/rooms/:id', async (req, res) => {
    try {
        const room = await Room.findOne({ roomId: req.params.id });
        if (room) {
            res.json({ exists: true, adminId: room.adminId });
        } else {
            res.status(404).json({ exists: false, message: 'Invalid room code' });
        }
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

app.delete('/api/rooms/:id', authenticateToken, async (req, res) => {
    try {
        const room = await Room.findOne({ roomId: req.params.id });
        if (!room) return res.status(404).json({ error: 'Room not found' });
        
        if (room.adminId !== req.user.userId) {
            return res.status(403).json({ error: 'Only the creator can delete this room' });
        }

        await Room.deleteOne({ roomId: req.params.id });
        
        // Notify all clients in the room via socket
        io.to(req.params.id).emit('room-deleted', { message: 'The room has been deleted by the admin' });
        
        res.json({ message: 'Room deleted successfully' });
    } catch (err) {
        res.status(500).json({ error: 'Failed to delete room' });
    }
});

app.get('/api/rooms/my-rooms/:adminId', authenticateToken, async (req, res) => {
    if (req.user.userId !== req.params.adminId) {
        return res.status(403).json({ error: 'Unauthorized to view these rooms' });
    }
    try {
        const rooms = await Room.find({ adminId: req.params.adminId }).sort({ createdAt: -1 });
        res.json(rooms);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch your rooms' });
    }
});

// Sanitize AI error messages so API keys or internal URLs are never leaked to the client
function getSafeAIErrorMessage(error) {
    const rawMsg = String(error?.message || '');
    if (rawMsg.toLowerCase().includes('safety')) {
        return 'The AI response was stopped by safety filters. Try rephrasing your request.';
    }
    if (rawMsg.includes('429') || rawMsg.toLowerCase().includes('quota') || rawMsg.toLowerCase().includes('rate')) {
        return 'AI service rate limit reached. Please wait a moment and try again.';
    }
    return 'Unable to generate AI response right now. Please try again.';
}

// Express Gemini Streaming Chat Endpoint (Server-Side Only, Authenticated & Rate-Limited)
app.post('/api/ai/chat', authenticateToken, aiRateLimiter, async (req, res) => {
    const { messages, html, css, js, userMsgText } = req.body;
    
    // Set headers for Server-Sent Events (SSE) and disable reverse-proxy buffering on Render
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    
    try {
        // Strictly read server-only environment variables (never VITE_* variables)
        const apiKey = process.env.GEMINI_API_KEY;
        const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
        
        if (!apiKey) {
            res.write(`data: ${JSON.stringify({ error: "AI service is not configured on the server." })}\n\n`);
            res.end();
            return;
        }

        const chatModel = new ChatGoogleGenerativeAI({
            apiKey: apiKey,
            model: modelName,
            modelName: modelName,
            maxOutputTokens: 4096,
            temperature: 0.7,
            safetySettings: [
                { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
                { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
            ],
        });

        const systemInstruction = `You are a world-class senior developer helping the user in a live code playground.

OUTPUT RULES:
1. FOR WEBSITE/UI REQUESTS: You MUST provide ALL THREE BLOCKS: \`\`\`html, \`\`\`css, AND \`\`\`js.
2. FOR LOGIC/DSA QUESTIONS: Provide ONLY the JavaScript block (\`\`\`js\`).

GENERAL GUIDELINES:
- Always provide the full code within the block(s).
- Briefly explain your logic.
- Wrap code in triple backticks.`;

        const langchainMessages = [new SystemMessage(systemInstruction)];
        
        if (Array.isArray(messages)) {
            messages.slice(-5).forEach(m => {
                if (m && typeof m.text === 'string') {
                    if (m.sender === 'user') langchainMessages.push(new HumanMessage(m.text));
                    else if (m.sender === 'ai') langchainMessages.push(new AIMessage(m.text));
                }
            });
        }

        const contextualPrompt = `CURRENT CODE IN EDITOR:
--- HTML ---
${html || ''}
--- CSS ---
${css || ''}
--- JS ---
${js || ''}
USER REQUEST: ${userMsgText || ''}
INSTRUCTION: Update the code. You MUST provide the updated HTML, CSS, and JS blocks.`;

        langchainMessages.push(new HumanMessage(contextualPrompt));

        const stream = await chatModel.stream(langchainMessages);

        for await (const chunk of stream) {
            if (chunk && chunk.content) {
                res.write(`data: ${JSON.stringify({ text: chunk.content })}\n\n`);
            }
        }
        res.end();
    } catch (error) {
        // Redact any potential key from server logs as well
        const redactedLog = String(error?.message || 'Unknown error').replace(/AIza[0-9A-Za-z-_]{35}/g, '[REDACTED_API_KEY]');
        console.error("AI Assistant Server Error:", redactedLog);
        res.write(`data: ${JSON.stringify({ error: getSafeAIErrorMessage(error) })}\n\n`);
        res.end();
    }
});

const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: corsOriginValidator,
        methods: ["GET", "POST"],
        credentials: true
    }
});

const userSocketMap = {};

function getAllConnectedUsers(roomId) {
    return Array.from(io.sockets.adapter.rooms.get(roomId) || []).map((socketId) => {
        return {
            socketId,
            username: userSocketMap[socketId],
        };
    });
}

io.on('connection', (socket) => {
    socket.on('join', async ({ roomId, username }) => {
        try {
            if (!roomId || typeof roomId !== 'string') return;
            // Verify room existence in MongoDB before joining
            const room = await Room.findOne({ roomId });
            if (!room) {
                socket.emit('error', { message: 'Invalid room code' });
                return;
            }

            userSocketMap[socket.id] = username || 'Guest';
            socket.join(roomId);
            const clients = getAllConnectedUsers(roomId);
            
            clients.forEach(({ socketId }) => {
                io.to(socketId).emit('joined', {
                    clients,
                    username: userSocketMap[socket.id],
                    socketId: socket.id,
                });
            });
        } catch (err) {
            socket.emit('error', { message: 'Failed to join room' });
        }
    });

    socket.on('leave', ({ roomId }) => {
        if (!roomId || typeof roomId !== 'string') return;
        socket.in(roomId).emit('disconnected', {
            socketId: socket.id,
            username: userSocketMap[socket.id],
        });
        socket.leave(roomId);
    });

    socket.on('code-change', ({ roomId, code, type }) => {
        if (!roomId || !socket.rooms.has(roomId)) return;
        socket.in(roomId).emit('code-change', { code, type });
    });

    socket.on('sync-code', ({ socketId, code, type }) => {
        if (!socketId) return;
        io.to(socketId).emit('code-change', { code, type });
    });

    socket.on('disconnecting', () => {
        const rooms = [...socket.rooms];
        rooms.forEach((roomId) => {
            if (roomId !== socket.id) {
                socket.in(roomId).emit('disconnected', {
                    socketId: socket.id,
                    username: userSocketMap[socket.id],
                });
            }
        });
        delete userSocketMap[socket.id];
    });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server listening on port ${PORT}`));


