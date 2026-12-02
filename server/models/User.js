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
        if (!rows[0]) return null;
        return {
            id: String(rows[0].id),
            email: rows[0].email,
            username: rows[0].username,
            createdAt: rows[0].created_at
        };
    },

    async create({ email, username, password }) {
        const { rows } = await query(
            'INSERT INTO users (email, username, password) VALUES ($1, $2, $3) RETURNING id, email, username, created_at',
            [email, username, password]
        );
        return {
            id: String(rows[0].id),
            email: rows[0].email,
            username: rows[0].username,
            createdAt: rows[0].created_at
        };
    }
};

export default UserModel;
