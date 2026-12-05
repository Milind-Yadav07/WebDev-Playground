import pg from 'pg';

const { Pool } = pg;

let pool = null;

export function getPool() {
    if (pool) return pool;

    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        throw new Error('DATABASE_URL environment variable is not set.');
    }

    const useSsl = process.env.DB_SSL === 'false'
        ? false
        : (
            !connectionString.includes('localhost') &&
            !connectionString.includes('127.0.0.1') &&
            !connectionString.includes('@db:')
        );

    pool = new Pool({
        connectionString,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000
    });

    pool.on('error', (err) => {
        console.error('Unexpected PostgreSQL pool error:', err.message);
    });

    return pool;
}

export async function query(text, params = []) {
    return getPool().query(text, params);
}

export async function connectDatabase() {
    const isProduction = process.env.NODE_ENV === 'production';

    if (!process.env.DATABASE_URL) {
        console.error('CRITICAL: DATABASE_URL environment variable is not set.');
        if (isProduction) process.exit(1);
        return;
    }

    try {
        await query('SELECT 1');

        // Auto-initialize relational PostgreSQL tables with Foreign Keys & Indexes
        await query(`
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                email VARCHAR(255),
                username VARCHAR(80) NOT NULL,
                password TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);

        // Seamlessly migrate existing username-based tables to email + OAuth auth
        await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255);`);
        await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);`);
        await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS github_id VARCHAR(255);`);
        await query(`ALTER TABLE users ALTER COLUMN password DROP NOT NULL;`);
        await query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS users_username_key;`);
        await query(`DROP INDEX IF EXISTS idx_users_username_lower;`);
        await query(`ALTER TABLE users ALTER COLUMN username TYPE VARCHAR(80);`);
        await query(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
            ON users (LOWER(email))
            WHERE email IS NOT NULL;
        `);
        await query(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id
            ON users (google_id)
            WHERE google_id IS NOT NULL;
        `);
        await query(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_users_github_id
            ON users (github_id)
            WHERE github_id IS NOT NULL;
        `);

        await query(`
            CREATE TABLE IF NOT EXISTS snippets (
                snippet_id VARCHAR(16) PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                author_username VARCHAR(80) NOT NULL,
                title VARCHAR(80) NOT NULL,
                language VARCHAR(20) NOT NULL,
                code TEXT NOT NULL DEFAULT '',
                html TEXT NOT NULL DEFAULT '',
                css TEXT NOT NULL DEFAULT '',
                js TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);

        await query(`ALTER TABLE snippets ALTER COLUMN author_username TYPE VARCHAR(80);`);

        await query(`
            CREATE INDEX IF NOT EXISTS idx_snippets_user_id ON snippets(user_id);
        `);

        await query(`
            CREATE TABLE IF NOT EXISTS password_reset_otps (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                email VARCHAR(255) NOT NULL,
                otp_hash TEXT NOT NULL,
                attempts INTEGER NOT NULL DEFAULT 0,
                expires_at TIMESTAMPTZ NOT NULL,
                used_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);

        await query(`
            CREATE INDEX IF NOT EXISTS idx_password_reset_otps_user_id
            ON password_reset_otps(user_id);
        `);

        await query(`
            CREATE INDEX IF NOT EXISTS idx_password_reset_otps_email_lower
            ON password_reset_otps(LOWER(email));
        `);

        console.log('PostgreSQL connected and relational schema verified');
    } catch (err) {
        console.error('PostgreSQL connection error:', err.message);
        if (isProduction) process.exit(1);
    }
}
