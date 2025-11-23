import { Worker } from 'bullmq';
import dotenv from 'dotenv';
import { createRedisConnection } from './config/redis.js';
import { generateThumbnails } from './processors/thumbnailProcessor.js';

dotenv.config();

const connection = createRedisConnection();

const worker = new Worker('thumbnail', generateThumbnails, {
  connection,
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '2'),
  limiter: {
    max: 10,
    duration: 60000, // 10 jobs per minute
  },
});

worker.on('completed', (job) => {
  console.log(`✅ Job ${job.id} completed`);
});

worker.on('failed', (job, err) => {
  console.error(`❌ Job ${job?.id} failed:`, err.message);
});

worker.on('error', (err) => {
  console.error('Worker error:', err);
});

console.log('🚀 Thumbnail worker started');

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, closing worker...');
  await worker.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, closing worker...');
  await worker.close();
  process.exit(0);
});
