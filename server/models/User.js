import { query } from '../config/db.js';

function mapUserRow(row) {
    if (!row) return null;
    return {
        id: String(row.id),
        email: row.email,
        username: row.username,
        password: row.password,
        hasPassword: Boolean(row.password),
        googleId: row.google_id || null,
        githubId: row.github_id || null,
        createdAt: row.created_at
    };
}

function mapPublicUserRow(row) {
    if (!row) return null;
    return {
        id: String(row.id),
        email: row.email,
        username: row.username,
        hasPassword: Boolean(row.has_password),
        googleId: row.google_id || null,
        githubId: row.github_id || null,
        createdAt: row.created_at
    };
}

const PUBLIC_USER_COLS = 'id, email, username, (password IS NOT NULL) AS has_password, google_id, github_id, created_at';
const FULL_USER_COLS = 'id, email, username, password, google_id, github_id, created_at';

const UserModel = {
    async findByEmail(email) {
        const { rows } = await query(
            `SELECT ${FULL_USER_COLS} FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
            [email]
        );
        return mapUserRow(rows[0]);
    },

    async findByGoogleId(googleId) {
        const { rows } = await query(
            `SELECT ${PUBLIC_USER_COLS} FROM users WHERE google_id = $1 LIMIT 1`,
            [String(googleId)]
        );
        return mapPublicUserRow(rows[0]);
    },

    async findByGithubId(githubId) {
        const { rows } = await query(
            `SELECT ${PUBLIC_USER_COLS} FROM users WHERE github_id = $1 LIMIT 1`,
            [String(githubId)]
        );
        return mapPublicUserRow(rows[0]);
    },

    async findById(id) {
        const numericId = Number(id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            return null;
        }
        const { rows } = await query(
            `SELECT ${PUBLIC_USER_COLS} FROM users WHERE id = $1 LIMIT 1`,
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
            `SELECT ${FULL_USER_COLS} FROM users WHERE id = $1 LIMIT 1`,
            [numericId]
        );
        return mapUserRow(rows[0]);
    },

    async create({ email, username, password = null, googleId = null, githubId = null }) {
        const { rows } = await query(
            `INSERT INTO users (email, username, password, google_id, github_id)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING ${PUBLIC_USER_COLS}`,
            [email, username, password, googleId, githubId]
        );
        return mapPublicUserRow(rows[0]);
    },

    async linkOAuthProvider(id, { googleId, githubId }) {
        const numericId = Number(id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            return null;
        }
        if (googleId) {
            const { rows } = await query(
                `UPDATE users SET google_id = $1 WHERE id = $2 RETURNING ${PUBLIC_USER_COLS}`,
                [String(googleId), numericId]
            );
            return mapPublicUserRow(rows[0]);
        }
        if (githubId) {
            const { rows } = await query(
                `UPDATE users SET github_id = $1 WHERE id = $2 RETURNING ${PUBLIC_USER_COLS}`,
                [String(githubId), numericId]
            );
            return mapPublicUserRow(rows[0]);
        }
        return this.findById(numericId);
    },

    async updateProfile(id, { username, email }) {
        const numericId = Number(id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            return null;
        }
        const { rows } = await query(
            `UPDATE users SET username = $1, email = $2 WHERE id = $3 RETURNING ${PUBLIC_USER_COLS}`,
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
