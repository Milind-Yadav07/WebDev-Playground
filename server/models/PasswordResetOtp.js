import { query } from '../config/db.js';

function mapOtpRow(row) {
    if (!row) return null;
    return {
        id: row.id,
        userId: String(row.user_id),
        email: row.email,
        otpHash: row.otp_hash,
        attempts: row.attempts,
        expiresAt: row.expires_at,
        usedAt: row.used_at,
        createdAt: row.created_at
    };
}

const PasswordResetOtpModel = {
    async findLatestActiveByEmail(email) {
        const { rows } = await query(
            `SELECT id, user_id, email, otp_hash, attempts, expires_at, used_at, created_at
             FROM password_reset_otps
             WHERE LOWER(email) = LOWER($1) AND used_at IS NULL
             ORDER BY created_at DESC
             LIMIT 1`,
            [email]
        );
        return mapOtpRow(rows[0]);
    },

    async create({ userId, email, otpHash, expiresAt }) {
        const numericUserId = Number(userId);
        // Invalidate any previous unused OTPs for this user
        await query(
            'DELETE FROM password_reset_otps WHERE user_id = $1 AND used_at IS NULL',
            [numericUserId]
        );

        const { rows } = await query(
            `INSERT INTO password_reset_otps (user_id, email, otp_hash, expires_at)
             VALUES ($1, $2, $3, $4)
             RETURNING id, user_id, email, otp_hash, attempts, expires_at, used_at, created_at`,
            [numericUserId, email, otpHash, expiresAt]
        );
        return mapOtpRow(rows[0]);
    },

    async incrementAttempts(id) {
        const { rows } = await query(
            `UPDATE password_reset_otps
             SET attempts = attempts + 1
             WHERE id = $1
             RETURNING attempts`,
            [id]
        );
        return rows[0]?.attempts ?? 0;
    },

    async markUsed(id) {
        await query(
            'UPDATE password_reset_otps SET used_at = NOW() WHERE id = $1',
            [id]
        );
    },

    async deleteById(id) {
        await query(
            'DELETE FROM password_reset_otps WHERE id = $1',
            [id]
        );
    }
};

export default PasswordResetOtpModel;
