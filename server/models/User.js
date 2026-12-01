import { query } from '../config/db.js';

function mapUserRow(row) {
    if (!row) return null;
    return {
        id: String(row.id),
        username: row.username,
        password: row.password,
        createdAt: row.created_at
    };
}

const UserModel = {
    async findByUsername(username) {
        const { rows } = await query(
            'SELECT id, username, password, created_at FROM users WHERE username = $1 LIMIT 1',
            [username]
        );
        return mapUserRow(rows[0]);
    },

    async findById(id) {
        const { rows } = await query(
            'SELECT id, username, created_at FROM users WHERE id = $1 LIMIT 1',
            [Number(id)]
        );
        if (!rows[0]) return null;
        return {
            id: String(rows[0].id),
            username: rows[0].username,
            createdAt: rows[0].created_at
        };
    },

    async create({ username, password }) {
        const { rows } = await query(
            'INSERT INTO users (username, password) VALUES ($1, $2) RETURNING id, username, created_at',
            [username, password]
        );
        return {
            id: String(rows[0].id),
            username: rows[0].username,
            createdAt: rows[0].created_at
        };
    }
};

export default UserModel;
