import { Router } from 'express';
import { compileCode } from '../controllers/compileController.js';
import { compileRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/', compileRateLimiter, compileCode);

export default router;
