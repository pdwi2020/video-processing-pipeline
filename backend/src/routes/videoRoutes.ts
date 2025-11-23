import express from 'express';
import { body } from 'express-validator';
import {
  uploadVideo,
  getVideos,
  getVideoById,
  deleteVideo,
  updateVideo,
} from '../controllers/videoController.js';
import { authenticate } from '../middleware/auth.js';
import { validateVideoUpload } from '../middleware/validation.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Upload video
router.post('/upload', validateVideoUpload, uploadVideo);

// Get all videos for user
router.get('/', getVideos);

// Get single video
router.get('/:id', getVideoById);

// Update video
router.patch('/:id', updateVideo);

// Delete video
router.delete('/:id', deleteVideo);

export default router;
