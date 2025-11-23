import { Queue, QueueEvents } from 'bullmq';
import { getRedisClient } from './redis.js';

export let transcodeQueue: Queue;
export let thumbnailQueue: Queue;
export let mlAnalysisQueue: Queue;

export async function initializeQueues() {
  const connection = getRedisClient();

  // Transcode Queue
  transcodeQueue = new Queue('transcode', {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
      removeOnComplete: {
        count: 100, // Keep last 100 completed jobs
        age: 24 * 3600, // Keep for 24 hours
      },
      removeOnFail: {
        count: 500, // Keep last 500 failed jobs
      },
    },
  });

  // Thumbnail Queue
  thumbnailQueue = new Queue('thumbnail', {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      removeOnComplete: {
        count: 100,
        age: 24 * 3600,
      },
      removeOnFail: {
        count: 500,
      },
    },
  });

  // ML Analysis Queue
  mlAnalysisQueue = new Queue('ml-analysis', {
    connection,
    defaultJobOptions: {
      attempts: 2,
      backoff: {
        type: 'exponential',
        delay: 3000,
      },
      removeOnComplete: {
        count: 50,
        age: 24 * 3600,
      },
      removeOnFail: {
        count: 200,
      },
    },
  });

  // Queue Events for monitoring
  const transcodeEvents = new QueueEvents('transcode', { connection });
  const thumbnailEvents = new QueueEvents('thumbnail', { connection });
  const mlAnalysisEvents = new QueueEvents('ml-analysis', { connection });

  transcodeEvents.on('completed', ({ jobId }) => {
    console.log(`✅ Transcode job ${jobId} completed`);
  });

  transcodeEvents.on('failed', ({ jobId, failedReason }) => {
    console.error(`❌ Transcode job ${jobId} failed: ${failedReason}`);
  });

  thumbnailEvents.on('completed', ({ jobId }) => {
    console.log(`✅ Thumbnail job ${jobId} completed`);
  });

  thumbnailEvents.on('failed', ({ jobId, failedReason }) => {
    console.error(`❌ Thumbnail job ${jobId} failed: ${failedReason}`);
  });

  mlAnalysisEvents.on('completed', ({ jobId }) => {
    console.log(`✅ ML Analysis job ${jobId} completed`);
  });

  mlAnalysisEvents.on('failed', ({ jobId, failedReason }) => {
    console.error(`❌ ML Analysis job ${jobId} failed: ${failedReason}`);
  });

  console.log('✅ Job queues initialized');
}

export function getTranscodeQueue(): Queue {
  if (!transcodeQueue) {
    throw new Error('Transcode queue not initialized');
  }
  return transcodeQueue;
}

export function getThumbnailQueue(): Queue {
  if (!thumbnailQueue) {
    throw new Error('Thumbnail queue not initialized');
  }
  return thumbnailQueue;
}

export function getMlAnalysisQueue(): Queue {
  if (!mlAnalysisQueue) {
    throw new Error('ML Analysis queue not initialized');
  }
  return mlAnalysisQueue;
}
