import express from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { 
  getChatHistory, 
  sendMessage, 
  clearChatHistory 
} from '../controllers/chatController.js';
import rateLimit from 'express-rate-limit';
import asyncHandler from '../utils/asyncHandler.js';

const router = express.Router();

// Rate limiting configuration
const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later'
});

// Apply JWT authentication and rate limiting to all routes
router.use(authenticateJWT);
router.use(chatLimiter);

// Chat routes
router.get('/history', asyncHandler(getChatHistory));
router.post('/message', asyncHandler(sendMessage));
router.delete('/clear', asyncHandler(clearChatHistory));

export default router; 