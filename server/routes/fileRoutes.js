import express from 'express';
import multer from 'multer';
import { uploadFile, getAllFiles, deleteFile, analyzeFile } from '../controllers/fileController.js';
import { isAdmin } from '../middleware/adminMiddleware.js';
import { authenticateJWT } from '../middleware/auth.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = express.Router();

// Configure multer for memory storage
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    // Allow images, PDFs, and text files
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'application/pdf',
      'text/plain',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only images, PDFs, and text files are allowed.'));
    }
  },
});

// Upload a file (authenticated users only)
router.post('/upload', authenticateJWT, upload.single('file'), asyncHandler(uploadFile));

// Analyze a file (authenticated users only)
router.post('/analyze/:fileId', authenticateJWT, asyncHandler(analyzeFile));

// Get all files (admin only)
router.get('/all', authenticateJWT, isAdmin, asyncHandler(getAllFiles));

// Delete a file (admin only)
router.delete('/:id', authenticateJWT, isAdmin, asyncHandler(deleteFile));

export default router; 