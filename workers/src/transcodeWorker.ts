import { Worker } from 'bullmq';
import dotenv from 'dotenv';
import { createRedisConnection } from './config/redis.js';
import { transcodeVideo } from './processors/transcodeProcessor.js';

dotenv.config();

const connection = createRedisConnection();

const worker = new Worker('transcode', transcodeVideo, {
  connection,
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '2'),
  limiter: {
    max: 5,
    duration: 60000, // 5 jobs per minute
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

console.log('🚀 Transcode worker started');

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
