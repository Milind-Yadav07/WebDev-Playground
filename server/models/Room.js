import { query } from '../config/db.js';

export const VALID_ROOM_CODE_TYPES = ['python', 'c', 'cpp', 'java', 'javascript', 'html', 'css', 'js'];
export const VALID_ROOM_LANGUAGES = ['python', 'c', 'cpp', 'java', 'javascript', 'web'];

function mapRoomRow(row) {
    if (!row) return null;
    return {
        roomId: row.room_id,
        adminId: String(row.admin_id),
        isLocked: Boolean(row.is_locked),
        activeLanguage: row.active_language || 'python',
        codeState: row.code_state && typeof row.code_state === 'object' ? row.code_state : {},
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

const RoomModel = {
    async create({ roomId, adminId, isLocked = false, activeLanguage = 'python', codeState = {} }) {
        const { rows } = await query(
            `INSERT INTO rooms (room_id, admin_id, is_locked, active_language, code_state)
             VALUES ($1, $2, $3, $4, $5::jsonb)
             RETURNING room_id, admin_id, is_locked, active_language, code_state, created_at, updated_at`,
            [roomId, Number(adminId), Boolean(isLocked), activeLanguage, JSON.stringify(codeState)]
        );
        return mapRoomRow(rows[0]);
    },

    async findByRoomId(roomId) {
        const { rows } = await query(
            `SELECT room_id, admin_id, is_locked, active_language, code_state, created_at, updated_at
             FROM rooms WHERE room_id = $1 LIMIT 1`,
            [roomId]
        );
        return mapRoomRow(rows[0]);
    },

    async findByAdminId(adminId) {
        const { rows } = await query(
            `SELECT room_id, admin_id, is_locked, active_language, code_state, created_at, updated_at
             FROM rooms WHERE admin_id = $1 ORDER BY created_at DESC`,
            [Number(adminId)]
        );
        return rows.map(mapRoomRow);
    },

    async updateLock(roomId, isLocked) {
        const { rows } = await query(
            `UPDATE rooms
             SET is_locked = $2, updated_at = NOW()
             WHERE room_id = $1
             RETURNING room_id, admin_id, is_locked, active_language, code_state, created_at, updated_at`,
            [roomId, Boolean(isLocked)]
        );
        return mapRoomRow(rows[0]);
    },

    async mergeState(roomId, { activeLanguage, codePatch }) {
        await query(
            `UPDATE rooms
             SET active_language = COALESCE($2, active_language),
                 code_state = code_state || $3::jsonb,
                 updated_at = NOW()
             WHERE room_id = $1`,
            [roomId, activeLanguage || null, JSON.stringify(codePatch || {})]
        );
    },

    async deleteByRoomId(roomId) {
        await query('DELETE FROM rooms WHERE room_id = $1', [roomId]);
    }
};

export default RoomModel;
