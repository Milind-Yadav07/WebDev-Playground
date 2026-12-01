import RoomModel from '../models/Room.js';

// Runtime cache for room RBAC lock state + debounced PostgreSQL persistence
export const roomRuntimeCache = new Map();

export async function ensureRoomCache(roomId) {
    if (roomRuntimeCache.has(roomId)) return roomRuntimeCache.get(roomId);
    const room = await RoomModel.findByRoomId(roomId);
    if (!room) return null;

    const entry = {
        adminId: room.adminId,
        isLocked: Boolean(room.isLocked),
        activeLanguage: room.activeLanguage || 'python',
        pendingCode: {},
        languageDirty: false,
        saveTimer: null
    };
    roomRuntimeCache.set(roomId, entry);
    return entry;
}

export async function flushRoomPersist(roomId) {
    const entry = roomRuntimeCache.get(roomId);
    if (!entry) return;
    if (entry.saveTimer) {
        clearTimeout(entry.saveTimer);
        entry.saveTimer = null;
    }

    const codePatch = { ...entry.pendingCode };
    const hasCodeChanges = Object.keys(codePatch).length > 0;
    const activeLanguage = entry.languageDirty ? entry.activeLanguage : null;

    if (!hasCodeChanges && !activeLanguage) return;

    entry.pendingCode = {};
    entry.languageDirty = false;

    try {
        await RoomModel.mergeState(roomId, { activeLanguage, codePatch });
    } catch (err) {
        console.error(`Failed to persist room ${roomId}:`, err.message);
    }
}

export function scheduleRoomPersist(roomId) {
    const entry = roomRuntimeCache.get(roomId);
    if (!entry) return;
    if (entry.saveTimer) clearTimeout(entry.saveTimer);
    entry.saveTimer = setTimeout(() => {
        flushRoomPersist(roomId);
    }, 1500);
}

export function clearRoomCache(roomId) {
    const cached = roomRuntimeCache.get(roomId);
    if (cached?.saveTimer) clearTimeout(cached.saveTimer);
    roomRuntimeCache.delete(roomId);
}
