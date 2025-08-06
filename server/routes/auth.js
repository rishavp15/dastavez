import express from 'express';
import rateLimit from 'express-rate-limit';
import { 
  checkEmail, 
  signup, 
  login, 
  getCurrentUser, 
  logout, 
  forgotPasswordRequest, 
  verifyResetOTP, 
  resetPassword 
} from '../controllers/authController.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = express.Router();

// Rate limiting configuration
const authLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 20, // limit each IP to 20 requests per windowMs
  message: 'Too many authentication attempts, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
});

const loginLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 15, // limit each IP to 15 login attempts per 15 minutes
  message: 'Too many login attempts, please try again in 15 minutes',
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Don't count successful logins
});


// Public routes with rate limiting
router.post('/check-email', authLimiter, asyncHandler(checkEmail));
router.post('/signup', authLimiter, asyncHandler(signup));
router.post('/login', [loginLimiter], asyncHandler(login));

// Forgot password routes
router.post('/forgot-password', asyncHandler(forgotPasswordRequest));
router.post('/verify-reset-otp', asyncHandler(verifyResetOTP));
router.post('/reset-password', asyncHandler(resetPassword));

// Protected routes
router.get('/user', asyncHandler(getCurrentUser));
router.post('/logout', asyncHandler(logout));

export default router; 