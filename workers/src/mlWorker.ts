import { Worker } from 'bullmq';
import dotenv from 'dotenv';
import { createRedisConnection } from './config/redis.js';
import { analyzeVideo } from './processors/mlProcessor.js';

dotenv.config();

const connection = createRedisConnection();

const worker = new Worker('ml-analysis', analyzeVideo, {
  connection,
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '1'), // Lower concurrency for ML
  limiter: {
    max: 3,
    duration: 60000, // 3 jobs per minute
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

console.log('🚀 ML Analysis worker started');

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
