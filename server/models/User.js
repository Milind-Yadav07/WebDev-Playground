import { query } from '../config/db.js';

function mapUserRow(row) {
    if (!row) return null;
    return {
        id: String(row.id),
        email: row.email,
        username: row.username,
        password: row.password,
        createdAt: row.created_at
    };
}

function mapPublicUserRow(row) {
    if (!row) return null;
    return {
        id: String(row.id),
        email: row.email,
        username: row.username,
        createdAt: row.created_at
    };
}

const UserModel = {
    async findByEmail(email) {
        const { rows } = await query(
            'SELECT id, email, username, password, created_at FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
            [email]
        );
        return mapUserRow(rows[0]);
    },

    async findById(id) {
        const numericId = Number(id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            return null;
        }
        const { rows } = await query(
            'SELECT id, email, username, created_at FROM users WHERE id = $1 LIMIT 1',
            [numericId]
        );
        return mapPublicUserRow(rows[0]);
    },

    async findByIdWithPassword(id) {
        const numericId = Number(id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            return null;
        }
        const { rows } = await query(
            'SELECT id, email, username, password, created_at FROM users WHERE id = $1 LIMIT 1',
            [numericId]
        );
        return mapUserRow(rows[0]);
    },

    async create({ email, username, password }) {
        const { rows } = await query(
            'INSERT INTO users (email, username, password) VALUES ($1, $2, $3) RETURNING id, email, username, created_at',
            [email, username, password]
        );
        return mapPublicUserRow(rows[0]);
    },

    async updateProfile(id, { username, email }) {
        const numericId = Number(id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            return null;
        }
        const { rows } = await query(
            'UPDATE users SET username = $1, email = $2 WHERE id = $3 RETURNING id, email, username, created_at',
            [username, email, numericId]
        );
        if (!rows[0]) return null;

        // Keep denormalized author_username on saved snippets in sync
        await query(
            'UPDATE snippets SET author_username = $1 WHERE user_id = $2',
            [username, numericId]
        );

        return mapPublicUserRow(rows[0]);
    },

    async updatePassword(id, hashedPassword) {
        const numericId = Number(id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            return false;
        }
        const result = await query(
            'UPDATE users SET password = $1 WHERE id = $2',
            [hashedPassword, numericId]
        );
        return result.rowCount > 0;
    },

    async deleteById(id) {
        const numericId = Number(id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            return false;
        }
        const result = await query(
            'DELETE FROM users WHERE id = $1',
            [numericId]
        );
        return result.rowCount > 0;
    }
};

export default UserModel;
