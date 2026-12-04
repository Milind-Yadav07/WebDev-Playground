import { Router } from 'express';
import {
    register,
    login,
    getMe,
    updateProfile,
    changePassword,
    deleteAccount,
    forgotPassword,
    verifyResetOtp,
    resetPassword
} from '../controllers/authController.js';
import {
    startGoogleAuth,
    handleGoogleCallback,
    startGithubAuth,
    handleGithubCallback,
    exchangeOAuthCode
} from '../controllers/oauthController.js';
import { authenticateToken } from '../middleware/authMiddleware.js';
import {
    loginRateLimiter,
    registerRateLimiter,
    forgotPasswordRateLimiter,
    resetPasswordRateLimiter
} from '../middleware/rateLimiter.js';

const router = Router();

router.post('/register', registerRateLimiter, register);
router.post('/login', loginRateLimiter, login);
router.post('/forgot-password', forgotPasswordRateLimiter, forgotPassword);
router.post('/verify-reset-otp', resetPasswordRateLimiter, verifyResetOtp);
router.post('/reset-password', resetPasswordRateLimiter, resetPassword);

// Google & GitHub OAuth 2.0
router.get('/google', startGoogleAuth);
router.get('/google/callback', handleGoogleCallback);
router.get('/github', startGithubAuth);
router.get('/github/callback', handleGithubCallback);
router.post('/oauth/exchange', loginRateLimiter, exchangeOAuthCode);

router.get('/me', authenticateToken, getMe);
router.put('/profile', authenticateToken, updateProfile);
router.put('/password', authenticateToken, changePassword);
router.delete('/account', authenticateToken, deleteAccount);

export default router;
