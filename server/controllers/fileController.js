import File from '../models/File.js';
import { validateFile, uploadToCloudinaryWithRetry, deleteFromCloudinaryWithRetry } from '../utils/fileHandler.js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import fetch from 'node-fetch';
import Chat from '../models/Chat.js';
import User from '../models/User.js';
import { AppError } from '../utils/errors.js';
import redis from '../utils/redisClient.js';

// Initialize Gemini
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Helper function to get file content from Cloudinary
const getFileContent = async (file) => {
  try {
    // Get file content from Cloudinary URL
    const response = await fetch(file.fileUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch file content: ${response.statusText}`);
    }

    // For text-based files, return the text content
    if (file.fileType.startsWith('text/') || 
        file.fileType === 'application/pdf' || 
        file.fileType === 'application/msword' || 
        file.fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      const buffer = await response.buffer();
      return buffer.toString('utf-8');
    }

    // For other file types, return a message indicating the file type
    return `This is a ${file.fileType} file. Please note that analysis is optimized for text-based documents.`;
  } catch (error) {
    console.error('Error getting file content:', error);
    return null;
  }
};

// Upload a file
export const uploadFile = async (req, res) => {
  try {
    const { file } = req;
    
    // Validate file
    validateFile(file);

    if (!req.user || !req.user.id) {
      throw new AppError('User not authenticated', 401);
    }

    // Get user and check subscription status
    const user = await User.findById(req.user.id).select('subscriptionStatus remainingMessages').lean();
    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Check if user is premium or has remaining messages
    if (user.subscriptionStatus !== 'premium') {
      if (!user.remainingMessages || user.remainingMessages <= 0) {
        throw new AppError('No remaining messages. Please upgrade to premium for unlimited access.', 403);
      }
    }

    // Upload to Cloudinary with retry
    const cloudinaryResult = await uploadToCloudinaryWithRetry(file, 'chat-files');

    // Create file record in database
    const newFile = new File({
      fileName: file.originalname,
      fileType: file.mimetype,
      fileSize: file.size,
      fileUrl: cloudinaryResult.secure_url,
      publicId: cloudinaryResult.public_id,
      uploadedBy: req.user.id
    });

    await newFile.save();

    // Populate the uploadedBy field before sending response
    await newFile.populate('uploadedBy', 'firstName lastName email');

    // Invalidate file list cache
    await redis.del('files:all');

    // Use lean() for response
    const fileObj = await File.findById(newFile._id)
      .select('fileName fileType fileSize fileUrl uploadedBy createdAt')
      .populate('uploadedBy', 'firstName lastName email')
      .lean();

    res.status(201).json({
      message: 'File uploaded successfully',
      file: fileObj,
      remainingMessages: user.subscriptionStatus === 'premium' ? null : user.remainingMessages,
      subscriptionStatus: user.subscriptionStatus
    });
  } catch (error) {
    // If file was uploaded to Cloudinary but database save failed,
    // attempt to delete the file from Cloudinary
    if (error.message.includes('Error uploading file') && req.file) {
      try {
        await deleteFromCloudinaryWithRetry(req.file.publicId);
      } catch (deleteError) {
        console.error('Failed to delete file after upload error:', deleteError);
      }
    }
    throw new AppError(error.message || 'Error uploading file', 500);
  }
};

// Analyze a file
export const analyzeFile = async (req, res) => {
  try {
    const fileId = req.params.fileId;
    const { question } = req.body;
    const file = await File.findById(fileId).lean();
    
    if (!file) {
      throw new AppError('File not found', 404);
    }

    // Check if user owns the file or is admin
    if (file.uploadedBy.toString() !== req.user.id && !req.user.isAdmin) {
      throw new AppError('Unauthorized to analyze this file', 403);
    }

    // Get file content
    const content = await getFileContent(file);
    if (!content) {
      throw new AppError('Could not read file content', 400);
    }

    // Get user and check subscription status
    const user = await User.findById(req.user.id).select('subscriptionStatus remainingMessages').lean();
    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Check if user is premium or has remaining messages
    if (user.subscriptionStatus !== 'premium') {
      if (!user.remainingMessages || user.remainingMessages <= 0) {
        throw new AppError('No remaining messages. Please upgrade to premium for unlimited access.', 403);
      }
    }

    // Decrement message count for non-premium users
    if (user.subscriptionStatus !== 'premium') {
      await User.findByIdAndUpdate(req.user.id, {
        $inc: { remainingMessages: -1 }
      });
    }

    // Generate analysis using Gemini
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
    const prompt = question 
      ? `Answer the following question about this document:\n\nQuestion: ${question}\n\nDocument:\n${content}`
      : `Analyze the following document and provide a summary:\n\n${content}`;
    const result = await model.generateContent(prompt);
    const analysis = result.response.text();

    // Update remaining messages count
    const updatedUser = await User.findById(req.user.id).select('remainingMessages subscriptionStatus').lean();

    res.json({
      success: true,
      fileName: file.fileName,
      analysis,
      remainingMessages: updatedUser.subscriptionStatus === 'premium' ? null : updatedUser.remainingMessages,
      subscriptionStatus: updatedUser.subscriptionStatus
    });
  } catch (error) {
    throw new AppError(error.message || 'Error analyzing file', 500);
  }
};

// Get all files (admin only)
export const getAllFiles = async (req, res) => {
  try {
    // Try cache first
    const cached = await redis.get('files:all');
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    // Pagination (remove if not needed)
    // const page = parseInt(req.query.page) || 1;
    // const limit = parseInt(req.query.limit) || 20;

    const files = await File.find()
      .select('fileName fileType fileSize fileUrl uploadedBy createdAt')
      .populate('uploadedBy', 'firstName lastName email')
      .sort({ createdAt: -1 })
      // .skip((page - 1) * limit)
      // .limit(limit)
      .lean();

    // Cache for 2 minutes
    await redis.set('files:all', JSON.stringify(files), 'EX', 120);
    res.json(files); // Return just the array
  } catch (error) {
    throw new AppError(error.message || 'Error fetching files', 500);
  }
};

// Delete a file
export const deleteFile = async (req, res) => {
  try {
    const file = await File.findById(req.params.id).lean();
    if (!file) {
      throw new AppError('File not found', 404);
    }

    // Check if user owns the file or is admin
    if (file.uploadedBy.toString() !== req.user.id && !req.user.isAdmin) {
      throw new AppError('Unauthorized to delete this file', 403);
    }

    // Delete from Cloudinary with retry
    const deleted = await deleteFromCloudinaryWithRetry(file.publicId);
    if (!deleted) {
      console.error('Failed to delete file from Cloudinary:', file.publicId);
    }

    // Delete from database
    await File.deleteOne({ _id: req.params.id });

    // Invalidate file list cache
    await redis.del('files:all');

    res.json({ message: 'File deleted successfully' });
  } catch (error) {
    throw new AppError(error.message || 'Error deleting file', 500);
  }
}; 