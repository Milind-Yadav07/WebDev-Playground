import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../middleware/authMiddleware.js';
import { VALID_ROOM_CODE_TYPES, VALID_ROOM_LANGUAGES } from '../models/Room.js';
import {
    roomRuntimeCache,
    ensureRoomCache,
    flushRoomPersist,
    scheduleRoomPersist
} from './roomCache.js';

export function registerSocketHandlers(io) {
    const userSocketMap = {};

    // Attach verified userId to sockets when a valid JWT is supplied in handshake auth
    io.use((socket, next) => {
        const token = socket.handshake?.auth?.token;
        if (token && typeof token === 'string') {
            jwt.verify(token, getJwtSecret(), (err, decoded) => {
                if (!err && decoded?.userId) {
                    socket.userId = String(decoded.userId);
                }
                next();
            });
        } else {
            next();
        }
    });

    function getAllConnectedUsers(roomId) {
        return Array.from(io.sockets.adapter.rooms.get(roomId) || []).map((socketId) => ({
            socketId,
            username: userSocketMap[socketId]
        }));
    }

    io.on('connection', (socket) => {
        socket.on('join', async ({ roomId, username }) => {
            try {
                if (!roomId || typeof roomId !== 'string') return;
                const entry = await ensureRoomCache(roomId);
                if (!entry) {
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
                        isLocked: entry.isLocked
                    });
                });
            } catch {
                socket.emit('error', { message: 'Failed to join room' });
            }
        });

        socket.on('leave', ({ roomId }) => {
            if (!roomId || typeof roomId !== 'string') return;
            socket.in(roomId).emit('disconnected', {
                socketId: socket.id,
                username: userSocketMap[socket.id]
            });
            socket.leave(roomId);

            const remaining = io.sockets.adapter.rooms.get(roomId);
            if (!remaining || remaining.size === 0) {
                flushRoomPersist(roomId).then(() => roomRuntimeCache.delete(roomId));
            }
        });

        socket.on('code-change', async ({ roomId, code, type }) => {
            if (!roomId || !socket.rooms.has(roomId)) return;
            if (!VALID_ROOM_CODE_TYPES.includes(type) || typeof code !== 'string' || code.length > 100000) return;

            const entry = await ensureRoomCache(roomId);
            if (!entry) return;

            // Server-side RBAC: block edits from non-admins when room is locked in View-Only mode
            if (entry.isLocked && socket.userId !== entry.adminId) {
                socket.emit('room-locked-reject', {
                    message: 'Room is in View-Only mode. Only the admin can edit code.'
                });
                return;
            }

            entry.pendingCode[type] = code;
            scheduleRoomPersist(roomId);
            socket.in(roomId).emit('code-change', { code, type });
        });

        socket.on('language-change', async ({ roomId, language }) => {
            if (!roomId || !socket.rooms.has(roomId)) return;
            if (!VALID_ROOM_LANGUAGES.includes(language)) return;

            const entry = await ensureRoomCache(roomId);
            if (!entry) return;

            if (entry.isLocked && socket.userId !== entry.adminId) {
                return;
            }

            entry.activeLanguage = language;
            entry.languageDirty = true;
            scheduleRoomPersist(roomId);
            socket.in(roomId).emit('language-change', { language });
        });

        socket.on('sync-code', ({ socketId, code, type }) => {
            if (!socketId) return;
            io.to(socketId).emit('code-change', { code, type });
        });

        // Shared Output Sync: notify room when someone starts running code
        socket.on('run-started', ({ roomId, language }) => {
            if (!roomId || !socket.rooms.has(roomId)) return;
            socket.in(roomId).emit('run-started', {
                language,
                triggeredBy: userSocketMap[socket.id] || 'Collaborator'
            });
        });

        // Shared Output Sync: broadcast compiled terminal output or web snapshot to everyone in the room
        socket.on('output-sync', ({ roomId, language, result, webSnapshot }) => {
            if (!roomId || !socket.rooms.has(roomId)) return;
            const triggeredBy = userSocketMap[socket.id] || 'Collaborator';

            if (language === 'web' && webSnapshot && typeof webSnapshot === 'object') {
                socket.in(roomId).emit('output-sync', {
                    language: 'web',
                    triggeredBy,
                    webSnapshot: {
                        html: typeof webSnapshot.html === 'string' ? webSnapshot.html.slice(0, 100000) : '',
                        css: typeof webSnapshot.css === 'string' ? webSnapshot.css.slice(0, 100000) : '',
                        js: typeof webSnapshot.js === 'string' ? webSnapshot.js.slice(0, 100000) : ''
                    }
                });
                return;
            }

            if (result && typeof result === 'object') {
                socket.in(roomId).emit('output-sync', {
                    language,
                    triggeredBy,
                    result: {
                        stdout: typeof result.stdout === 'string' ? result.stdout.slice(0, 50000) : '',
                        stderr: typeof result.stderr === 'string' ? result.stderr.slice(0, 50000) : '',
                        exitCode: result.exitCode ?? null,
                        executionTimeMs: result.executionTimeMs ?? null
                    }
                });
            }
        });

        socket.on('disconnecting', () => {
            const rooms = [...socket.rooms];
            rooms.forEach((roomId) => {
                if (roomId !== socket.id) {
                    socket.in(roomId).emit('disconnected', {
                        socketId: socket.id,
                        username: userSocketMap[socket.id]
                    });
                    const roomSockets = io.sockets.adapter.rooms.get(roomId);
                    if (!roomSockets || roomSockets.size <= 1) {
                        flushRoomPersist(roomId).then(() => roomRuntimeCache.delete(roomId));
                    }
                }
            });
            delete userSocketMap[socket.id];
        });
    });
}
