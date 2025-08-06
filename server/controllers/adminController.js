import User from '../models/User.js';
import Subscription from '../models/Subscription.js';
import redis from '../utils/redisClient.js';
import { AppError } from '../utils/errors.js';

// Get all users (for admin dashboard)
export const users = async (req, res) => {
  try {
    // Invalidate financial stats cache to ensure fresh data
    await redis.del('admin:financialStats');
    
    const users = await User.find({})
      .select('firstName lastName email isActive createdAt subscriptionStatus')
      .lean();
    res.json(users);
  } catch (error) {
    throw new AppError(error.message || 'Error fetching users', 500);
  }
};
  
// Remove a user
export const removeUser = async (req, res) => {
    try {
      const userId = req.params.id;
      const user = await User.findByIdAndDelete(userId).lean();
      if (!user) {
        throw new AppError('User not found', 404);
      }
      // Invalidate admin stats cache
      await redis.del('admin:financialStats');
      res.json({ message: 'User removed successfully' });
    } catch (error) {
      throw new AppError(error.message || 'Error removing user', 500);
    }
};
  
// Get financial statistics
export const financialStats = async (req, res) => {
    try {
      // 1. Try to get from Redis cache
      const cachedStats = await redis.get('admin:financialStats');
      if (cachedStats) {
        return res.json(JSON.parse(cachedStats));
      }
      // 2. If not cached, compute
      const totalUsers = await User.countDocuments({ isActive: true });
      const premiumUsers = await User.countDocuments({ subscriptionStatus: 'premium' });
      const totalRevenue = await Subscription.aggregate([
        { $group: { _id: null, total: { $sum: '$amount' } } },
        { $project: { _id: 0, total: 1 } }
      ]);
      const stats = {
        totalUsers,
        premiumUsers,
        totalRevenue: totalRevenue[0]?.total || 0
      };
      // 3. Cache in Redis for 20 seconds
      await redis.set('admin:financialStats', JSON.stringify(stats), 'EX', 20);
      res.json(stats);
    } catch (error) {
      throw new AppError(error.message || 'Error fetching financial statistics', 500);
    }
};
  
// Update subscription pricing
export const updateSubscriptionPricing = async (req, res) => {
    try {
      const { amount } = req.body;
      
      if (!amount || amount <= 0) {
        throw new AppError('Invalid subscription amount', 400);
      }
      
      // Update default subscription amount in the system
      // This is a placeholder - you might want to implement this based on your specific subscription model
      await Subscription.updateMany({}, { $set: { defaultAmount: amount } });
      
      res.json({ message: 'Subscription pricing updated successfully' });
    } catch (error) {
      throw new AppError(error.message || 'Error updating subscription pricing', 500);
    }
};
  