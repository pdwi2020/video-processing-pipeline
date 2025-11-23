import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import prisma from '../config/database.js';
import { getTranscodeQueue, getThumbnailQueue, getMlAnalysisQueue } from '../config/queue.js';

export async function getJobsByVideoId(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.id;
    const { videoId } = req.params;

    // Verify video ownership
    const video = await prisma.video.findFirst({
      where: {
        id: videoId,
        userId,
      },
    });

    if (!video) {
      res.status(404).json({
        success: false,
        message: 'Video not found',
      });
      return;
    }

    // Get jobs for this video
    const jobs = await prisma.job.findMany({
      where: { videoId },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: { jobs },
    });
  } catch (error) {
    console.error('Get jobs error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get jobs',
    });
  }
}

export async function retryJob(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.id;
    const { jobId } = req.params;

    // Find job and verify ownership
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        video: true,
      },
    });

    if (!job) {
      res.status(404).json({
        success: false,
        message: 'Job not found',
      });
      return;
    }

    // @ts-ignore - video relation exists
    if (job.video.userId !== userId) {
      res.status(403).json({
        success: false,
        message: 'Unauthorized',
      });
      return;
    }

    if (job.status !== 'FAILED') {
      res.status(400).json({
        success: false,
        message: 'Only failed jobs can be retried',
      });
      return;
    }

    // Re-queue the job
    let queue;
    switch (job.type) {
      case 'TRANSCODE':
        queue = getTranscodeQueue();
        await queue.add('transcode-video', job.data);
        break;
      case 'THUMBNAIL':
        queue = getThumbnailQueue();
        await queue.add('generate-thumbnails', job.data);
        break;
      case 'ML_ANALYSIS':
        queue = getMlAnalysisQueue();
        await queue.add('analyze-video', job.data);
        break;
    }

    // Update job status
    const updatedJob = await prisma.job.update({
      where: { id: jobId },
      data: {
        status: 'PENDING',
        attempts: 0,
        error: null,
        failedAt: null,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Job queued for retry',
      data: { job: updatedJob },
    });
  } catch (error) {
    console.error('Retry job error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retry job',
    });
  }
}

export async function getQueueStats(req: AuthRequest, res: Response): Promise<void> {
  try {
    const transcodeQueue = getTranscodeQueue();
    const thumbnailQueue = getThumbnailQueue();
    const mlAnalysisQueue = getMlAnalysisQueue();

    const [transcodeStats, thumbnailStats, mlAnalysisStats] = await Promise.all([
      transcodeQueue.getJobCounts(),
      thumbnailQueue.getJobCounts(),
      mlAnalysisQueue.getJobCounts(),
    ]);

    res.status(200).json({
      success: true,
      data: {
        transcode: transcodeStats,
        thumbnail: thumbnailStats,
        mlAnalysis: mlAnalysisStats,
      },
    });
  } catch (error) {
    console.error('Get queue stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get queue stats',
    });
  }
}
