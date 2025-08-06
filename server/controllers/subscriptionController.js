import Razorpay from 'razorpay';
import crypto from 'crypto';
import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import SubscriptionPrice from '../models/SubscriptionPrice.js';
import Coupon from '../models/Coupon.js';
import { AppError } from '../utils/errors.js';
import { createOrderWithRetry, verifyPaymentWithRetry, handleFailedPayment } from '../utils/payment.js';
import redis from '../utils/redisClient.js';

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Get current subscription price
export const getCurrentPrice = async () => {
  try {
    const cached = await redis.get('subscription:price');
    if (cached) {
      return JSON.parse(cached);
    }
    const subscription = await SubscriptionPrice.findOne()
      .select('amount')
      .lean();
    const price = subscription?.amount || 49900;
    await redis.set('subscription:price', JSON.stringify(price), 'EX', 600);
    return price;
  } catch (error) {
    throw new AppError(error.message || 'Error getting subscription price', 500);
  }
};

// Create a new order
export const createOrder = async (req, res) => {
  try {
    const { amount, currency = 'INR', couponCode } = req.body;
    const currentPrice = await getCurrentPrice();

    // Validate base amount
    if (amount !== currentPrice) {
      throw new AppError('Invalid Amount selected', 400);
    }

    let finalAmount = amount;
    let appliedCoupon = null;

    // Apply coupon if provided
    if (couponCode) {
      const coupon = await Coupon.findOne({ code: couponCode.toUpperCase() });
      if (!coupon) {
        throw new AppError('Invalid coupon code', 400);
      }

      try {
        const discountPercentage = await coupon.apply(req.user.id);
        finalAmount = Math.floor(amount * (1 - discountPercentage / 100));
        appliedCoupon = {
          code: coupon.code,
          discountPercentage,
          originalAmount: amount,
          finalAmount
        };
      } catch (error) {
        throw new AppError(error.message, 400);
      }
    }

    const order = await createOrderWithRetry(finalAmount, currency);
    
    // Store coupon info in Redis for verification
    if (appliedCoupon) {
      await redis.set(
        `order:${order.id}:coupon`,
        JSON.stringify(appliedCoupon),
        'EX',
        3600 // 1 hour expiry
      );
    }
    
    res.json({
      success: true,
      order,
      appliedCoupon
    });
  } catch (error) {
    await handleFailedPayment(null, error);
    throw new AppError(error.message || 'Error creating order', 500);
  }
};

// Verify payment and update subscription
export const verifyPayment = async (req, res) => {
  try {
    const { paymentId, orderId, signature } = req.body;

    // Verify payment
    const isValid = await verifyPaymentWithRetry(paymentId, orderId, signature);
    if (!isValid) {
      throw new AppError('Payment verification failed', 400);
    }

    // Get order details
    const order = await razorpay.orders.fetch(orderId);
    if (!order) {
      throw new AppError('Order not found', 404);
    }

    // Get coupon info if applied
    let couponInfo = null;
    const couponData = await redis.get(`order:${orderId}:coupon`);
    if (couponData) {
      couponInfo = JSON.parse(couponData);
      await redis.del(`order:${orderId}:coupon`);
    }

    // Update user's subscription
    const user = await User.findById(req.user.id);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Create or update subscription
    const subscription = await Subscription.findOneAndUpdate(
      { userId: user._id },
      {
        plan: 'premium',
        status: 'active',
        startDate: new Date(),
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
        amount: order.amount / 100,
        paymentHistory: {
          $push: {
            paymentId,
            amount: order.amount / 100,
            date: new Date(),
            couponApplied: couponInfo ? {
              code: couponInfo.code,
              discountPercentage: couponInfo.discountPercentage,
              originalAmount: couponInfo.originalAmount / 100
            } : null
          }
        }
      },
      { upsert: true, new: true }
    ).select('plan status startDate endDate paymentHistory').lean();

    // Update user's subscription status
    await User.findByIdAndUpdate(user._id, { 
      subscriptionStatus: 'premium',
      remainingMessages: null // Set to null for unlimited messages
    });

    // Invalidate caches
    await redis.del(`user:${user._id}`);
    await redis.del('admin:financialStats');

    res.json({
      success: true,
      subscription,
      appliedCoupon: couponInfo
    });
  } catch (error) {
    await handleFailedPayment(orderId, error);
    throw new AppError(error.message || 'Error verifying payment', 500);
  }
};

// Update subscription price (admin only)
export const updateSubscriptionPrice = async (req, res) => {
  try {
    const { amount } = req.body;
    if (!amount || amount <= 0) {
      throw new AppError('Invalid amount', 400);
    }

    // First try to find an existing subscription price
    let subscription = await SubscriptionPrice.findOne().select('amount').lean();
    
    if (!subscription) {
      // If no subscription exists, create a new one
      subscription = await SubscriptionPrice.create({ 
        amount,
        updatedBy: req.user._id // Add the current user's ID
      });
    } else {
      // Update existing subscription
      subscription = await SubscriptionPrice.findOneAndUpdate(
        { _id: subscription._id },
        { 
          amount,
          updatedBy: req.user._id // Add the current user's ID
        },
        { new: true }
      ).select('amount').lean();
    }

    // Invalidate price cache
    await redis.del('subscription:price');

    res.json({
      success: true,
      price: subscription.amount / 100 // Convert paise to rupees for response
    });
  } catch (error) {
    throw new AppError(error.message || 'Error updating subscription price', 500);
  }
};

// Get current subscription price
export const getSubscriptionPrice = async (req, res) => {
  try {
    const currentPrice = await getCurrentPrice();
    res.json({
      success: true,
      price: currentPrice / 100 // Convert paise to rupees
    });
  } catch (error) {
    throw new AppError(error.message || 'Error getting subscription price', 500);
  }
};

// Get subscription status
export const getSubscriptionStatus = async (req, res) => {
  try {
    const subscription = await Subscription.findOne({ user: req.user._id })
      .select('plan status startDate endDate')
      .lean();
    if (!subscription) {
      return res.json({
        success: true,
        subscription: {
          plan: 'free',
          status: 'active'
        }
      });
    }
    res.json({
      success: true,
      subscription
    });
  } catch (error) {
    throw new AppError(error.message || 'Error getting subscription status', 500);
  }
};

// Handle Razorpay webhook
export const handleWebhook = async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    // Verify webhook signature
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (expectedSignature !== signature) {
      throw new AppError('Invalid webhook signature', 400);
    }

    const { event, payload } = req.body;

    switch (event) {
      case 'payment.captured':
        // Handle successful payment
        break;
      case 'subscription.cancelled':
        // Handle subscription cancellation
        await Subscription.findOneAndUpdate(
          { razorpaySubscriptionId: payload.subscription.id },
          { status: 'cancelled' }
        );
        break;
      case 'subscription.expired':
        // Handle subscription expiration
        await Subscription.findOneAndUpdate(
          { razorpaySubscriptionId: payload.subscription.id },
          { status: 'expired' }
        );
        break;
    }

    res.json({ success: true });
  } catch (error) {
    throw new AppError(error.message || 'Error handling webhook', 500);
  }
};

// Add new coupon management endpoints
export const createCoupon = async (req, res) => {
  try {
    const { code, discountPercentage, maxUses, validFrom, validUntil } = req.body;

    const coupon = await Coupon.create({
      code: code.toUpperCase(),
      discountPercentage,
      maxUses,
      validFrom: new Date(validFrom),
      validUntil: new Date(validUntil)
    });

    res.json({
      success: true,
      coupon
    });
  } catch (error) {
    throw new AppError(error.message || 'Error creating coupon', 500);
  }
};

export const validateCoupon = async (req, res) => {
  try {
    const { code } = req.body;
    const coupon = await Coupon.findOne({ code: code.toUpperCase() });

    if (!coupon) {
      throw new AppError('Invalid coupon code', 400);
    }

    if (!coupon.isValid()) {
      throw new AppError('Coupon is not valid', 400);
    }

    if (coupon.hasUserUsed(req.user.id)) {
      throw new AppError('Coupon already used by this user', 400);
    }

    const currentPrice = await getCurrentPrice();
    const discountedAmount = Math.floor(currentPrice * (1 - coupon.discountPercentage / 100));

    res.json({
      success: true,
      coupon: {
        code: coupon.code,
        discountPercentage: coupon.discountPercentage,
        originalAmount: currentPrice,
        finalAmount: discountedAmount
      }
    });
  } catch (error) {
    throw new AppError(error.message || 'Error validating coupon', 500);
  }
};

export const getCoupons = async (req, res) => {
  try {
    const coupons = await Coupon.find()
      .select('code discountPercentage maxUses currentUses validFrom validUntil isActive')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      coupons
    });
  } catch (error) {
    throw new AppError(error.message || 'Error getting coupons', 500);
  }
}; 

// Edit a coupon
export const editCoupon = async (req, res) => {
  try {
    const { id } = req.params;
    //console.log(id);
    const { code, discountPercentage, maxUses, validFrom, validUntil } = req.body;

    const coupon = await Coupon.findByIdAndUpdate(
      id,
      {
        ...(code && { code: code.toUpperCase() }),
        ...(discountPercentage !== undefined && { discountPercentage }),
        ...(maxUses !== undefined && { maxUses }),
        ...(validFrom && { validFrom: new Date(validFrom) }),
        ...(validUntil && { validUntil: new Date(validUntil) }),
      },
      { new: true }
    );

    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Coupon not found' });
    }

    res.json({ success: true, coupon });
  } catch (error) {
    throw new AppError(error.message || 'Error editing coupon', 500);
  }
};

// Delete a coupon
export const deleteCoupon = async (req, res) => {
  try {
    const { id } = req.params;
    const coupon = await Coupon.findByIdAndDelete(id);

    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Coupon not found' });
    }

    res.json({ success: true, message: 'Coupon deleted' });
  } catch (error) {
    throw new AppError(error.message || 'Error deleting coupon', 500);
  }
};