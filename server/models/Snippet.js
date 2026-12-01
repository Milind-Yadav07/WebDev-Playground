import { query } from '../config/db.js';

export const ALLOWED_SNIPPET_LANGUAGES = ['python', 'c', 'cpp', 'java', 'javascript', 'web'];

function mapSnippetRow(row) {
    if (!row) return null;
    return {
        snippetId: row.snippet_id,
        userId: String(row.user_id),
        authorUsername: row.author_username,
        title: row.title,
        language: row.language,
        code: row.code || '',
        html: row.html || '',
        css: row.css || '',
        js: row.js || '',
        createdAt: row.created_at,
        updatedAt: row.updated_at
    };
}

const SnippetModel = {
    async findByUserId(userId) {
        const { rows } = await query(
            `SELECT snippet_id, user_id, author_username, title, language, code, html, css, js, created_at, updated_at
             FROM snippets
             WHERE user_id = $1
             ORDER BY updated_at DESC
             LIMIT 100`,
            [Number(userId)]
        );
        return rows.map(mapSnippetRow);
    },

    async findBySnippetId(snippetId) {
        const { rows } = await query(
            `SELECT snippet_id, user_id, author_username, title, language, code, html, css, js, created_at, updated_at
             FROM snippets
             WHERE snippet_id = $1
             LIMIT 1`,
            [snippetId]
        );
        return mapSnippetRow(rows[0]);
    },

    async create({ snippetId, userId, authorUsername, title, language, code, html, css, js }) {
        const { rows } = await query(
            `INSERT INTO snippets (snippet_id, user_id, author_username, title, language, code, html, css, js)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING snippet_id, user_id, author_username, title, language, code, html, css, js, created_at, updated_at`,
            [snippetId, Number(userId), authorUsername, title, language, code, html, css, js]
        );
        return mapSnippetRow(rows[0]);
    },

    async updateByOwner(snippetId, userId, { title, language, code, html, css, js }) {
        const { rows } = await query(
            `UPDATE snippets
             SET title = $3,
                 language = $4,
                 code = $5,
                 html = $6,
                 css = $7,
                 js = $8,
                 updated_at = NOW()
             WHERE snippet_id = $1 AND user_id = $2
             RETURNING snippet_id, user_id, author_username, title, language, code, html, css, js, created_at, updated_at`,
            [snippetId, Number(userId), title, language, code, html, css, js]
        );
        return mapSnippetRow(rows[0]);
    },

    async deleteByOwner(snippetId, userId) {
        const { rowCount } = await query(
            'DELETE FROM snippets WHERE snippet_id = $1 AND user_id = $2',
            [snippetId, Number(userId)]
        );
        return rowCount > 0;
    }
};

export default SnippetModel;
