import express from 'express';
import { isAdmin } from '../middleware/adminMiddleware.js';
import { users, removeUser, financialStats, updateSubscriptionPricing } from '../controllers/adminController.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = express.Router();

// Get all users (for admin dashboard)
router.get('/users', isAdmin, asyncHandler(users));
// Remove a user
router.delete('/users/:id', isAdmin, asyncHandler(removeUser));
// Get financial statistics
router.get('/financial-stats', isAdmin, asyncHandler(financialStats));
// Update subscription pricing
router.put('/subscription/pricing', isAdmin, asyncHandler(updateSubscriptionPricing));

export default router;
