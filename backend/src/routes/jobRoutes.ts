import express from 'express';
import {
  getJobsByVideoId,
  retryJob,
  getQueueStats,
} from '../controllers/jobController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

// All routes require authentication
router.use(authenticate);

// Get jobs for a video
router.get('/video/:videoId', getJobsByVideoId);

// Retry a failed job
router.post('/:jobId/retry', retryJob);

// Get queue statistics
router.get('/stats/queues', getQueueStats);

export default router;
