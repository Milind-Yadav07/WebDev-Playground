import { Router } from 'express';
import {
    register,
    login,
    getMe,
    updateProfile,
    changePassword,
    deleteAccount
} from '../controllers/authController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { loginRateLimiter, registerRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/register', registerRateLimiter, register);
router.post('/login', loginRateLimiter, login);
router.get('/me', authenticateToken, getMe);
router.put('/profile', authenticateToken, updateProfile);
router.put('/password', authenticateToken, changePassword);
router.delete('/account', authenticateToken, deleteAccount);

export default router;
