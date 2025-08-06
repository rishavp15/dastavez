import { v2 as cloudinary } from 'cloudinary';
import { AppError } from './errors.js';
import File from '../models/File.js';

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// Maximum file size (10MB)
const MAX_FILE_SIZE = 10 * 1024 * 1024;

// Allowed file types
const ALLOWED_FILE_TYPES = {
  'application/pdf': true,
  'application/msword': true,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': true,
  'text/plain': true,
  'text/csv': true,
  'application/json': true
};

// Validate file
export const validateFile = (file) => {
  if (!file) {
    throw new AppError('No file provided', 400);
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new AppError('File size exceeds 10MB limit', 400);
  }

  if (!ALLOWED_FILE_TYPES[file.mimetype]) {
    throw new AppError('File type not allowed', 400);
  }

  return true;
};

// Upload to Cloudinary with retry
export const uploadToCloudinaryWithRetry = async (fileOrBase64, folder = 'chat-files', retries = 0) => {
  try {
    let base64File;
    
    // Handle both file objects and base64 strings
    if (typeof fileOrBase64 === 'string') {
      base64File = fileOrBase64;
    } else if (fileOrBase64.buffer) {
      base64File = `data:${fileOrBase64.mimetype};base64,${fileOrBase64.buffer.toString('base64')}`;
    } else {
      throw new AppError('Invalid file format', 400);
    }

    const result = await cloudinary.uploader.upload(base64File, {
      folder,
      resource_type: 'auto'
    });
    return result;
  } catch (error) {
    if (retries < 3) {
      await new Promise(resolve => setTimeout(resolve, 1000 * (retries + 1)));
      return uploadToCloudinaryWithRetry(fileOrBase64, folder, retries + 1);
    }
    throw new AppError('Failed to upload file. Please try again.', 503);
  }
};

// Delete from Cloudinary with retry
export const deleteFromCloudinaryWithRetry = async (publicId, retries = 0) => {
  try {
    await cloudinary.uploader.destroy(publicId);
    return true;
  } catch (error) {
    if (retries < 3) {
      await new Promise(resolve => setTimeout(resolve, 1000 * (retries + 1)));
      return deleteFromCloudinaryWithRetry(publicId, retries + 1);
    }
    console.error('Failed to delete file from Cloudinary:', error);
    return false;
  }
};

// Cleanup orphaned files
export const cleanupOrphanedFiles = async () => {
  try {
    // Find files that are older than 24 hours and not associated with any chat
    const orphanedFiles = await File.find({
      createdAt: { $lt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      'chatId': { $exists: false }
    });

    for (const file of orphanedFiles) {
      try {
        // Delete from Cloudinary
        await deleteFromCloudinaryWithRetry(file.publicId);
        // Delete from database
        await file.deleteOne();
      } catch (error) {
        console.error(`Failed to cleanup file ${file._id}:`, error);
      }
    }

    return orphanedFiles.length;
  } catch (error) {
    console.error('Error in cleanupOrphanedFiles:', error);
    return 0;
  }
};

// Schedule cleanup job
export const scheduleCleanup = () => {
  // Run cleanup every 24 hours
  setInterval(async () => {
    const count = await cleanupOrphanedFiles();
    console.log(`Cleaned up ${count} orphaned files`);
  }, 24 * 60 * 60 * 1000);
}; 