import express from 'express';
import { sendContactEmail } from '../controllers/contactController.js';
import asyncHandler from '../utils/asyncHandler.js';

const router = express.Router();

router.post('/contact', asyncHandler(sendContactEmail));

export default router;