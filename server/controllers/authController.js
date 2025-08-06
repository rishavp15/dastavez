import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { hashPassword, comparePassword } from '../utils/password.js';
import { generateOTP } from '../utils/otp.js';
import { sendEmail } from '../utils/email.js';
import redis from '../utils/redisClient.js';
import { AppError } from '../utils/errors.js';

export const checkEmail = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });

    if (user) {
      return res.json({ exists: true });
    }

    const otp = generateOTP();
    console.log(otp);
    
    await sendEmail(
      email,
      'Your OTP for Law AI Signup',
      `Your OTP is: ${otp}. This OTP will expire in 10 minutes.`,
      `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Your Law AI Verification Code</h2>
          <p>Your OTP is: <strong>${otp}</strong></p>
          <p>This OTP will expire in 10 minutes.</p>
          <p>If you didn't request this code, please ignore this email.</p>
        </div>
      `
    );

    // Store OTP in Redis with 10 min expiry
    await redis.set(`otp:${email}`, otp, 'EX', 600);

    res.json({ exists: false, message: 'OTP sent successfully' });
  } catch (error) {
    throw new AppError(error.message || 'Error processing request', 500);
  }
};

export const signup = async (req, res) => {
  try {
    const { firstName, lastName, password, confirmPassword, otp, email } = req.body;
    // Get OTP from Redis
    const storedOTP = await redis.get(`otp:${email}`);
    if (!storedOTP || otp !== storedOTP) {
      throw new AppError('Invalid or expired OTP', 400);
    }

    if (password !== confirmPassword) {
      throw new AppError('Passwords do not match', 400);
    }

    const hashedPassword = await hashPassword(password);

    const user = new User({
      email,
      firstName,
      lastName,
      password: hashedPassword,
      isVerified: true,
      subscriptionStatus: 'free'
    });

    await user.save();

    const token = jwt.sign(
      { 
        id: user._id, 
        email: user.email, 
        subscriptionStatus: 'free',
        isAdmin: user.isAdmin || false
      },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    // Delete OTP from Redis after use
    await redis.del(`otp:${email}`);

    res.json({ token, user: { email, firstName, lastName, subscriptionStatus: 'free' } });
  } catch (error) {
    throw new AppError(error.message || 'Error creating account', 500);
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const ip = req.ip;
    // Rate limiting: allow max 5 attempts per minute per IP
    const attempts = await redis.incr(`login:attempts:${ip}`);
    if (attempts === 1) await redis.expire(`login:attempts:${ip}`, 60);
    if (attempts > 5) {
      throw new AppError('Too many login attempts. Please try again later.', 429);
    }

    const user = await User.findOne({ email }).lean();

    if (!user) {
      throw new AppError('Invalid credentials', 401);
    }

    const isMatch = await comparePassword(password, user.password);
    if (!isMatch) {
      throw new AppError('Invalid credentials', 401);
    }

    // On successful login, reset the rate limit counter
    await redis.del(`login:attempts:${ip}`);

    const token = jwt.sign(
      { 
        id: user._id, 
        email: user.email, 
        subscriptionStatus: user.subscriptionStatus,
        isAdmin: user.isAdmin
      },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    await User.findByIdAndUpdate(user._id, { lastLogin: Date.now() });

    res.json({ 
      token, 
      user: { 
        email, 
        firstName: user.firstName, 
        lastName: user.lastName,
        subscriptionStatus: user.subscriptionStatus,
        remainingMessages: user.remainingMessages
      } 
    });
  } catch (error) {
    throw new AppError(error.message || 'Error logging in', 500);
  }
};

export const getCurrentUser = async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      throw new AppError('No token provided', 401);
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select('-password -__v').lean();
    
    if (!user) {
      throw new AppError('User not found', 404);
    }

    res.json(user);
  } catch (error) {
    throw new AppError(error.message || 'Invalid token', 401);
  }
};

export const logout = (req, res) => {
  res.json({ message: 'Logged out successfully' });
}; 

// Forgot Password: Step 1 - Request OTP
export const forgotPasswordRequest = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) {
      // For security, do not reveal if user exists
      return res.json({ message: 'If this email exists, an OTP has been sent.' });
    }
    const otp = generateOTP();
    console.log(otp);
    await redis.set(`resetotp:${email}`, otp, 'EX', 600); // 10 min expiry
    await sendEmail(
      email,
      'Your OTP for Password Reset',
      `Your OTP is: ${otp}. This OTP will expire in 10 minutes.`,
      `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Password Reset Verification</h2>
        <p>Your OTP is: <strong>${otp}</strong></p>
        <p>This OTP will expire in 10 minutes.</p>
        <p>If you didn't request this, please ignore this email.</p>
      </div>`
    );
    res.json({ message: 'If this email exists, an OTP has been sent.' });
  } catch (error) {
    throw new AppError(error.message || 'Error processing request', 500);
  }
};

// Forgot Password: Step 2 - Verify OTP
export const verifyResetOTP = async (req, res) => {
  try {
    const { email, otp } = req.body;
    const storedOTP = await redis.get(`resetotp:${email}`);
    if (!storedOTP || otp !== storedOTP) {
      throw new AppError('Invalid or expired OTP', 400);
    }
    res.json({ message: 'OTP verified. You may now reset your password.' });
  } catch (error) {
    throw new AppError(error.message || 'Error verifying OTP', 500);
  }
};

// Forgot Password: Step 3 - Reset Password
export const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword, confirmPassword } = req.body;
    const storedOTP = await redis.get(`resetotp:${email}`);
    if (!storedOTP || otp !== storedOTP) {
      throw new AppError('Invalid or expired OTP', 400);
    }
    if (newPassword !== confirmPassword) {
      throw new AppError('Passwords do not match', 400);
    }
    const hashedPassword = await hashPassword(newPassword);
    await User.findOneAndUpdate({ email }, { password: hashedPassword });
    await redis.del(`resetotp:${email}`);
    res.json({ message: 'Password has been reset successfully.' });
  } catch (error) {
    throw new AppError(error.message || 'Error resetting password', 500);
  }
}; 