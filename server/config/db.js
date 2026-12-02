import pg from 'pg';

const { Pool } = pg;

let pool = null;

export function getPool() {
    if (pool) return pool;

    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        throw new Error('DATABASE_URL environment variable is not set.');
    }

    const useSsl = !connectionString.includes('localhost') && !connectionString.includes('127.0.0.1');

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

        // Seamlessly migrate existing username-based tables to email-based auth
        await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255);`);
        await query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS users_username_key;`);
        await query(`DROP INDEX IF EXISTS idx_users_username_lower;`);
        await query(`ALTER TABLE users ALTER COLUMN username TYPE VARCHAR(80);`);
        await query(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower
            ON users (LOWER(email))
            WHERE email IS NOT NULL;
        `);

        await query(`
            CREATE TABLE IF NOT EXISTS rooms (
                room_id VARCHAR(32) PRIMARY KEY,
                admin_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                is_locked BOOLEAN NOT NULL DEFAULT FALSE,
                active_language VARCHAR(20) NOT NULL DEFAULT 'python',
                code_state JSONB NOT NULL DEFAULT '{}'::jsonb,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);

        await query(`
            CREATE INDEX IF NOT EXISTS idx_rooms_admin_id ON rooms(admin_id);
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

        console.log('PostgreSQL connected and relational schema verified');
    } catch (err) {
        console.error('PostgreSQL connection error:', err.message);
        if (isProduction) process.exit(1);
    }
}
