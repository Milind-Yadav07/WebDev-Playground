import RoomModel, { VALID_ROOM_CODE_TYPES, VALID_ROOM_LANGUAGES } from '../models/Room.js';
import { roomRuntimeCache, clearRoomCache } from '../socket/roomCache.js';

function sanitizeCodeState(rawState) {
    const cleaned = {};
    if (!rawState || typeof rawState !== 'object') return cleaned;
    VALID_ROOM_CODE_TYPES.forEach((key) => {
        if (typeof rawState[key] === 'string' && rawState[key].length <= 100000) {
            cleaned[key] = rawState[key];
        }
    });
    return cleaned;
}

export async function createRoom(req, res) {
    const roomId = typeof req.body.roomId === 'string' ? req.body.roomId.trim() : '';
    const activeLanguage = VALID_ROOM_LANGUAGES.includes(req.body.activeLanguage)
        ? req.body.activeLanguage
        : 'python';
    const codeState = sanitizeCodeState(req.body.codeState);

    if (!roomId || !/^[a-zA-Z0-9_-]{4,32}$/.test(roomId)) {
        return res.status(400).json({ error: 'Invalid room ID format' });
    }

    try {
        const newRoom = await RoomModel.create({
            roomId,
            adminId: req.user.userId,
            isLocked: false,
            activeLanguage,
            codeState
        });

        res.json({
            message: 'Room created successfully',
            roomId: newRoom.roomId,
            isLocked: newRoom.isLocked
        });
    } catch (err) {
        if (err?.code === '23505') {
            return res.status(409).json({ error: 'Room ID already exists. Please try again.' });
        }
        console.error('Create room error:', err.message);
        res.status(500).json({ error: 'Failed to create room' });
    }
}

export async function getRoom(req, res) {
    try {
        const room = await RoomModel.findByRoomId(req.params.id);
        if (!room) {
            return res.status(404).json({ exists: false, message: 'Invalid room code' });
        }

        const cached = roomRuntimeCache.get(req.params.id);
        res.json({
            exists: true,
            adminId: room.adminId,
            isLocked: cached ? cached.isLocked : Boolean(room.isLocked),
            activeLanguage: cached?.activeLanguage || room.activeLanguage || 'python',
            codeState: {
                ...(room.codeState || {}),
                ...(cached?.pendingCode || {})
            }
        });
    } catch {
        res.status(500).json({ error: 'Server error' });
    }
}

export async function toggleRoomLock(req, res) {
    try {
        const room = await RoomModel.findByRoomId(req.params.id);
        if (!room) return res.status(404).json({ error: 'Room not found' });

        if (room.adminId !== req.user.userId) {
            return res.status(403).json({ error: 'Only the room admin can change lock settings' });
        }

        const nextLocked = typeof req.body.isLocked === 'boolean' ? req.body.isLocked : !room.isLocked;
        await RoomModel.updateLock(req.params.id, nextLocked);

        const cached = roomRuntimeCache.get(req.params.id);
        if (cached) {
            cached.isLocked = nextLocked;
        } else {
            roomRuntimeCache.set(req.params.id, {
                adminId: room.adminId,
                isLocked: nextLocked,
                activeLanguage: room.activeLanguage || 'python',
                pendingCode: {},
                languageDirty: false,
                saveTimer: null
            });
        }

        const io = req.app.get('io');
        io?.to(req.params.id).emit('room-lock-changed', { isLocked: nextLocked });

        res.json({ roomId: req.params.id, isLocked: nextLocked });
    } catch (err) {
        console.error('Toggle room lock error:', err.message);
        res.status(500).json({ error: 'Failed to update room lock state' });
    }
}

export async function deleteRoom(req, res) {
    try {
        const room = await RoomModel.findByRoomId(req.params.id);
        if (!room) return res.status(404).json({ error: 'Room not found' });

        if (room.adminId !== req.user.userId) {
            return res.status(403).json({ error: 'Only the creator can delete this room' });
        }

        clearRoomCache(req.params.id);
        await RoomModel.deleteByRoomId(req.params.id);

        const io = req.app.get('io');
        io?.to(req.params.id).emit('room-deleted', {
            message: 'The room has been deleted by the admin'
        });

        res.json({ message: 'Room deleted successfully' });
    } catch {
        res.status(500).json({ error: 'Failed to delete room' });
    }
}

export async function getMyRooms(req, res) {
    if (req.user.userId !== String(req.params.adminId)) {
        return res.status(403).json({ error: 'Unauthorized to view these rooms' });
    }
    try {
        const rooms = await RoomModel.findByAdminId(req.params.adminId);
        res.json(rooms);
    } catch {
        res.status(500).json({ error: 'Failed to fetch your rooms' });
    }
}
