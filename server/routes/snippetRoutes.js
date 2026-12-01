import { Router } from 'express';
import {
    getSnippets,
    createSnippet,
    getSnippetById,
    updateSnippet,
    deleteSnippet
} from '../controllers/snippetController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', authenticateToken, getSnippets);
router.post('/', authenticateToken, createSnippet);
router.get('/:id', getSnippetById);
router.put('/:id', authenticateToken, updateSnippet);
router.delete('/:id', authenticateToken, deleteSnippet);

export default router;
