import { Queue, QueueOptions, Job as BullJob } from 'bullmq';
import { getRedisConnection } from '../config/redis';
import { JobType } from '@prisma/client';
import { JobModel } from '../models';

// Queue names
export const QUEUE_NAMES = {
  TRANSCODE: 'video-transcode',
  THUMBNAIL: 'video-thumbnail',
  ML_ANALYSIS: 'video-ml-analysis',
} as const;

// Queue configurations
const queueConfig: QueueOptions = {
  connection: getRedisConnection(),
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: {
      age: 3600, // Keep completed jobs for 1 hour
      count: 100,
    },
    removeOnFail: {
      age: 86400, // Keep failed jobs for 24 hours
      count: 500,
    },
  },
};

// Create queues
const transcodeQueue = new Queue(QUEUE_NAMES.TRANSCODE, queueConfig);
const thumbnailQueue = new Queue(QUEUE_NAMES.THUMBNAIL, queueConfig);
const mlAnalysisQueue = new Queue(QUEUE_NAMES.ML_ANALYSIS, queueConfig);

export interface VideoJobData {
  videoId: string;
  userId: string;
  originalUrl: string;
  cloudinaryId?: string;
  filename: string;
  format: string;
  size: number;
  duration?: number;
}

export interface TranscodeJobData extends VideoJobData {
  targetResolutions: string[]; // ['360p', '480p', '720p', '1080p']
}

export interface ThumbnailJobData extends VideoJobData {
  intervals?: number; // Extract thumbnail every N seconds
  count?: number; // Or extract N thumbnails total
}

export interface MLAnalysisJobData extends VideoJobData {
  analyzeObjects?: boolean;
  analyzeScenes?: boolean;
  analyzeNSFW?: boolean;
}

export class QueueService {
  /**
   * Add transcode job to queue
   */
  static async addTranscodeJob(
    data: TranscodeJobData,
    options?: {
      priority?: number;
      delay?: number;
    }
  ): Promise<BullJob<TranscodeJobData>> {
    // Create database job record
    await JobModel.create({
      type: 'TRANSCODE' as JobType,
      videoId: data.videoId,
      priority: options?.priority || 0,
      data: data,
    });

    // Add to Bull queue
    const job = await transcodeQueue.add(
      'transcode-video',
      data,
      {
        jobId: `transcode-${data.videoId}`,
        priority: options?.priority,
        delay: options?.delay,
      }
    );

    console.log(`✅ Transcode job added: ${job.id} for video ${data.videoId}`);
    return job;
  }

  /**
   * Add thumbnail generation job to queue
   */
  static async addThumbnailJob(
    data: ThumbnailJobData,
    options?: {
      priority?: number;
      delay?: number;
    }
  ): Promise<BullJob<ThumbnailJobData>> {
    // Create database job record
    await JobModel.create({
      type: 'THUMBNAIL' as JobType,
      videoId: data.videoId,
      priority: options?.priority || 0,
      data: data,
    });

    // Add to Bull queue
    const job = await thumbnailQueue.add(
      'generate-thumbnail',
      data,
      {
        jobId: `thumbnail-${data.videoId}`,
        priority: options?.priority,
        delay: options?.delay,
      }
    );

    console.log(`✅ Thumbnail job added: ${job.id} for video ${data.videoId}`);
    return job;
  }

  /**
   * Add ML analysis job to queue
   */
  static async addMLAnalysisJob(
    data: MLAnalysisJobData,
    options?: {
      priority?: number;
      delay?: number;
    }
  ): Promise<BullJob<MLAnalysisJobData>> {
    // Create database job record
    await JobModel.create({
      type: 'ML_ANALYSIS' as JobType,
      videoId: data.videoId,
      priority: options?.priority || 0,
      data: data,
    });

    // Add to Bull queue
    const job = await mlAnalysisQueue.add(
      'analyze-video',
      data,
      {
        jobId: `ml-${data.videoId}`,
        priority: options?.priority,
        delay: options?.delay,
      }
    );

    console.log(`✅ ML analysis job added: ${job.id} for video ${data.videoId}`);
    return job;
  }

  /**
   * Add complete video processing pipeline
   */
  static async addVideoProcessingPipeline(
    data: VideoJobData,
    options?: {
      transcodeResolutions?: string[];
      generateThumbnails?: boolean;
      runMLAnalysis?: boolean;
      priority?: number;
    }
  ): Promise<{
    transcodeJob?: BullJob<TranscodeJobData>;
    thumbnailJob?: BullJob<ThumbnailJobData>;
    mlJob?: BullJob<MLAnalysisJobData>;
  }> {
    const jobs: any = {};

    // Add transcode job
    if (options?.transcodeResolutions && options.transcodeResolutions.length > 0) {
      jobs.transcodeJob = await this.addTranscodeJob(
        {
          ...data,
          targetResolutions: options.transcodeResolutions,
        },
        { priority: options?.priority }
      );
    }

    // Add thumbnail job (waits for transcode to complete)
    if (options?.generateThumbnails !== false) {
      jobs.thumbnailJob = await this.addThumbnailJob(
        {
          ...data,
          intervals: 10, // Every 10 seconds
        },
        {
          priority: options?.priority,
          delay: 30000, // Wait 30 seconds after transcode starts
        }
      );
    }

    // Add ML analysis job (runs in parallel)
    if (options?.runMLAnalysis !== false) {
      jobs.mlJob = await this.addMLAnalysisJob(
        {
          ...data,
          analyzeObjects: true,
          analyzeScenes: true,
          analyzeNSFW: true,
        },
        { priority: options?.priority }
      );
    }

    return jobs;
  }

  /**
   * Get job status
   */
  static async getJobStatus(jobId: string, queueName: string): Promise<any> {
    const queue = this.getQueue(queueName);
    const job = await queue.getJob(jobId);

    if (!job) {
      return null;
    }

    const state = await job.getState();
    const progress = job.progress;
    const failedReason = job.failedReason;

    return {
      id: job.id,
      name: job.name,
      data: job.data,
      state,
      progress,
      failedReason,
      attemptsMade: job.attemptsMade,
      timestamp: job.timestamp,
      processedOn: job.processedOn,
      finishedOn: job.finishedOn,
    };
  }

  /**
   * Cancel job
   */
  static async cancelJob(jobId: string, queueName: string): Promise<void> {
    const queue = this.getQueue(queueName);
    const job = await queue.getJob(jobId);

    if (job) {
      await job.remove();
      console.log(`❌ Job cancelled: ${jobId}`);
    }
  }

  /**
   * Retry failed job
   */
  static async retryJob(jobId: string, queueName: string): Promise<void> {
    const queue = this.getQueue(queueName);
    const job = await queue.getJob(jobId);

    if (job) {
      await job.retry();
      console.log(`🔄 Job retried: ${jobId}`);
    }
  }

  /**
   * Get queue statistics
   */
  static async getQueueStats(queueName: string) {
    const queue = this.getQueue(queueName);

    const [waiting, active, completed, failed, delayed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
      queue.getDelayedCount(),
    ]);

    return {
      queueName,
      waiting,
      active,
      completed,
      failed,
      delayed,
      total: waiting + active + completed + failed + delayed,
    };
  }

  /**
   * Get all queues statistics
   */
  static async getAllQueuesStats() {
    const [transcodeStats, thumbnailStats, mlStats] = await Promise.all([
      this.getQueueStats(QUEUE_NAMES.TRANSCODE),
      this.getQueueStats(QUEUE_NAMES.THUMBNAIL),
      this.getQueueStats(QUEUE_NAMES.ML_ANALYSIS),
    ]);

    return {
      transcode: transcodeStats,
      thumbnail: thumbnailStats,
      mlAnalysis: mlStats,
    };
  }

  /**
   * Get failed jobs
   */
  static async getFailedJobs(queueName: string, limit: number = 10) {
    const queue = this.getQueue(queueName);
    return queue.getFailed(0, limit);
  }

  /**
   * Clear completed jobs
   */
  static async clearCompleted(queueName: string): Promise<void> {
    const queue = this.getQueue(queueName);
    await queue.clean(0, 1000, 'completed');
    console.log(`🧹 Cleared completed jobs from ${queueName}`);
  }

  /**
   * Clear failed jobs
   */
  static async clearFailed(queueName: string): Promise<void> {
    const queue = this.getQueue(queueName);
    await queue.clean(0, 1000, 'failed');
    console.log(`🧹 Cleared failed jobs from ${queueName}`);
  }

  /**
   * Pause queue
   */
  static async pauseQueue(queueName: string): Promise<void> {
    const queue = this.getQueue(queueName);
    await queue.pause();
    console.log(`⏸️  Queue paused: ${queueName}`);
  }

  /**
   * Resume queue
   */
  static async resumeQueue(queueName: string): Promise<void> {
    const queue = this.getQueue(queueName);
    await queue.resume();
    console.log(`▶️  Queue resumed: ${queueName}`);
  }

  /**
   * Helper to get queue by name
   */
  private static getQueue(queueName: string): Queue {
    switch (queueName) {
      case QUEUE_NAMES.TRANSCODE:
        return transcodeQueue;
      case QUEUE_NAMES.THUMBNAIL:
        return thumbnailQueue;
      case QUEUE_NAMES.ML_ANALYSIS:
        return mlAnalysisQueue;
      default:
        throw new Error(`Unknown queue: ${queueName}`);
    }
  }

  /**
   * Shutdown all queues gracefully
   */
  static async shutdown(): Promise<void> {
    await Promise.all([
      transcodeQueue.close(),
      thumbnailQueue.close(),
      mlAnalysisQueue.close(),
    ]);
    console.log('✅ All queues closed');
  }
}

export default QueueService;

// Export queues for worker access
export { transcodeQueue, thumbnailQueue, mlAnalysisQueue };
