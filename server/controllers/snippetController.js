import crypto from 'crypto';
import SnippetModel, { ALLOWED_SNIPPET_LANGUAGES } from '../models/Snippet.js';

export async function getSnippets(req, res) {
    try {
        const snippets = await SnippetModel.findByUserId(req.user.userId);
        res.json(snippets);
    } catch {
        res.status(500).json({ error: 'Failed to fetch saved programs' });
    }
}

export async function createSnippet(req, res) {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const language = typeof req.body.language === 'string' ? req.body.language.toLowerCase().trim() : '';
    const code = typeof req.body.code === 'string' ? req.body.code : '';
    const html = typeof req.body.html === 'string' ? req.body.html : '';
    const css = typeof req.body.css === 'string' ? req.body.css : '';
    const js = typeof req.body.js === 'string' ? req.body.js : '';

    if (!title || title.length > 80) {
        return res.status(400).json({ error: 'Title is required and must be 80 characters or fewer' });
    }
    if (!ALLOWED_SNIPPET_LANGUAGES.includes(language)) {
        return res.status(400).json({ error: 'Unsupported language' });
    }
    if ((code.length + html.length + css.length + js.length) > 150000) {
        return res.status(400).json({ error: 'Program size exceeds maximum limit' });
    }

    try {
        const snippetId = crypto.randomBytes(5).toString('hex');
        const newSnippet = await SnippetModel.create({
            snippetId,
            userId: req.user.userId,
            authorUsername: req.user.username,
            title,
            language,
            code: language === 'web' ? '' : code,
            html: language === 'web' ? html : '',
            css: language === 'web' ? css : '',
            js: language === 'web' ? js : ''
        });
        res.status(201).json(newSnippet);
    } catch (err) {
        console.error('Create snippet error:', err.message);
        res.status(500).json({ error: 'Failed to save program' });
    }
}

export async function getSnippetById(req, res) {
    try {
        const snippet = await SnippetModel.findBySnippetId(req.params.id);
        if (!snippet) {
            return res.status(404).json({ error: 'Saved program not found' });
        }
        res.json(snippet);
    } catch {
        res.status(500).json({ error: 'Failed to load program' });
    }
}

export async function updateSnippet(req, res) {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const language = typeof req.body.language === 'string' ? req.body.language.toLowerCase().trim() : '';
    const code = typeof req.body.code === 'string' ? req.body.code : '';
    const html = typeof req.body.html === 'string' ? req.body.html : '';
    const css = typeof req.body.css === 'string' ? req.body.css : '';
    const js = typeof req.body.js === 'string' ? req.body.js : '';

    if (!title || title.length > 80) {
        return res.status(400).json({ error: 'Title is required and must be 80 characters or fewer' });
    }
    if (!ALLOWED_SNIPPET_LANGUAGES.includes(language)) {
        return res.status(400).json({ error: 'Unsupported language' });
    }
    if ((code.length + html.length + css.length + js.length) > 150000) {
        return res.status(400).json({ error: 'Program size exceeds maximum limit' });
    }

    try {
        const updated = await SnippetModel.updateByOwner(req.params.id, req.user.userId, {
            title,
            language,
            code: language === 'web' ? '' : code,
            html: language === 'web' ? html : '',
            css: language === 'web' ? css : '',
            js: language === 'web' ? js : ''
        });
        if (!updated) {
            return res.status(404).json({ error: 'Program not found or unauthorized' });
        }
        res.json(updated);
    } catch (err) {
        console.error('Update snippet error:', err.message);
        res.status(500).json({ error: 'Failed to update program' });
    }
}

export async function deleteSnippet(req, res) {
    try {
        const deleted = await SnippetModel.deleteByOwner(req.params.id, req.user.userId);
        if (!deleted) {
            return res.status(404).json({ error: 'Program not found or unauthorized' });
        }
        res.json({ message: 'Program deleted successfully' });
    } catch {
        res.status(500).json({ error: 'Failed to delete program' });
    }
}
