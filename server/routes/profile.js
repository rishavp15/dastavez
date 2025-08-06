import express from 'express';
import { authenticateJWT } from '../middleware/auth.js';
import { upload } from '../utils/upload.js';
import asyncHandler from '../utils/asyncHandler.js';
import {
  getProfile,
  updateProfile,
  uploadProfileImage,
  initiateEmailChange,
  verifyCurrentEmail,
  initiateNewEmail,
  completeEmailChange,
  initiatePasswordChange,
  completePasswordChange,
  resendPasswordOTP,
  resendCurrentEmailOTP,
  resendNewEmailOTP
} from '../controllers/profileController.js';

const router = express.Router();

// Get profile information
router.get('/info', authenticateJWT, asyncHandler(getProfile));

// Update profile information (name only)
router.put('/update', authenticateJWT, asyncHandler(updateProfile));

// Upload profile image
router.post('/profile-image', authenticateJWT, upload.single('profileImage'), asyncHandler(uploadProfileImage));

// Email change routes
router.post('/email/initiate-change', authenticateJWT, asyncHandler(initiateEmailChange));
router.post('/email/verify-current', authenticateJWT, asyncHandler(verifyCurrentEmail));
router.post('/email/initiate-new', authenticateJWT, asyncHandler(initiateNewEmail));
router.post('/email/complete-change', authenticateJWT, asyncHandler(completeEmailChange));
router.post('/email/resend-current-otp', authenticateJWT, asyncHandler(resendCurrentEmailOTP));
router.post('/email/resend-new-otp', authenticateJWT, asyncHandler(resendNewEmailOTP));

// Password change routes
router.post('/password/initiate-change', authenticateJWT, asyncHandler(initiatePasswordChange));
router.post('/password/complete-change', authenticateJWT, asyncHandler(completePasswordChange));
router.post('/password/resend-otp', authenticateJWT, asyncHandler(resendPasswordOTP));

export default router; 