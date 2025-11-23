import { Worker } from 'bullmq';
import dotenv from 'dotenv';
import { createRedisConnection } from './config/redis.js';
import { transcodeVideo } from './processors/transcodeProcessor.js';
import { generateThumbnails } from './processors/thumbnailProcessor.js';
import { analyzeVideo } from './processors/mlProcessor.js';

dotenv.config();

const connection = createRedisConnection();

console.log('🚀 Starting all workers...');

// Transcode Worker
const transcodeWorker = new Worker('transcode', transcodeVideo, {
  connection,
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '2'),
  limiter: {
    max: 5,
    duration: 60000,
  },
});

transcodeWorker.on('completed', (job) => {
  console.log(`✅ Transcode job ${job.id} completed`);
});

transcodeWorker.on('failed', (job, err) => {
  console.error(`❌ Transcode job ${job?.id} failed:`, err.message);
});

// Thumbnail Worker
const thumbnailWorker = new Worker('thumbnail', generateThumbnails, {
  connection,
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '2'),
  limiter: {
    max: 10,
    duration: 60000,
  },
});

thumbnailWorker.on('completed', (job) => {
  console.log(`✅ Thumbnail job ${job.id} completed`);
});

thumbnailWorker.on('failed', (job, err) => {
  console.error(`❌ Thumbnail job ${job?.id} failed:`, err.message);
});

// ML Analysis Worker
const mlWorker = new Worker('ml-analysis', analyzeVideo, {
  connection,
  concurrency: 1,
  limiter: {
    max: 3,
    duration: 60000,
  },
});

mlWorker.on('completed', (job) => {
  console.log(`✅ ML Analysis job ${job.id} completed`);
});

mlWorker.on('failed', (job, err) => {
  console.error(`❌ ML Analysis job ${job?.id} failed:`, err.message);
});

console.log('✅ All workers started successfully');

// Graceful shutdown
async function gracefulShutdown() {
  console.log('Shutting down workers...');
  await Promise.all([
    transcodeWorker.close(),
    thumbnailWorker.close(),
    mlWorker.close(),
  ]);
  process.exit(0);
}

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
