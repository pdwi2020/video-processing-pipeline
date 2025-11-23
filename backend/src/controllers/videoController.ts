import { Response } from 'express';
import { UploadedFile } from 'express-fileupload';
import { AuthRequest } from '../middleware/auth.js';
import prisma from '../config/database.js';
import { uploadVideoToCloudinary, deleteVideoFromCloudinary } from '../config/cloudinary.js';
import { getTranscodeQueue, getThumbnailQueue, getMlAnalysisQueue } from '../config/queue.js';

export async function uploadVideo(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.id;
    const { title, description } = req.body;
    const videoFile = req.files?.video as UploadedFile;

    if (!videoFile) {
      res.status(400).json({
        success: false,
        message: 'No video file provided',
      });
      return;
    }

    // Upload to Cloudinary
    console.log('📤 Uploading video to Cloudinary...');
    const uploadResult = await uploadVideoToCloudinary(videoFile.tempFilePath, {
      folder: 'video-processing-pipeline',
      publicId: `${userId}_${Date.now()}`,
    });

    // Create video record in database
    const video = await prisma.video.create({
      data: {
        userId,
        title: title || videoFile.name,
        description: description || null,
        filename: videoFile.name,
        originalUrl: uploadResult.url,
        cloudinaryId: uploadResult.cloudinaryId,
        thumbnailUrl: uploadResult.thumbnailUrl,
        duration: uploadResult.duration || null,
        size: videoFile.size,
        format: uploadResult.format,
        status: 'QUEUED',
      },
    });

    // Add jobs to processing queues
    const transcodeQueue = getTranscodeQueue();
    const thumbnailQueue = getThumbnailQueue();
    const mlAnalysisQueue = getMlAnalysisQueue();

    // Create transcode job
    await transcodeQueue.add('transcode-video', {
      videoId: video.id,
      cloudinaryId: uploadResult.cloudinaryId,
      originalUrl: uploadResult.url,
    });

    // Create thumbnail job
    await thumbnailQueue.add('generate-thumbnails', {
      videoId: video.id,
      cloudinaryId: uploadResult.cloudinaryId,
    });

    // Create ML analysis job (lower priority)
    await mlAnalysisQueue.add('analyze-video', {
      videoId: video.id,
      videoUrl: uploadResult.url,
    }, {
      priority: 10, // Lower priority
    });

    // Create job records in database
    await prisma.job.createMany({
      data: [
        {
          type: 'TRANSCODE',
          videoId: video.id,
          status: 'PENDING',
          data: { cloudinaryId: uploadResult.cloudinaryId },
        },
        {
          type: 'THUMBNAIL',
          videoId: video.id,
          status: 'PENDING',
          data: { cloudinaryId: uploadResult.cloudinaryId },
        },
        {
          type: 'ML_ANALYSIS',
          videoId: video.id,
          status: 'PENDING',
          data: { videoUrl: uploadResult.url },
        },
      ],
    });

    res.status(201).json({
      success: true,
      message: 'Video uploaded successfully and queued for processing',
      data: { video },
    });
  } catch (error) {
    console.error('Upload video error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to upload video',
    });
  }
}

export async function getVideos(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.id;
    const { page = 1, limit = 10, status } = req.query;

    const skip = (Number(page) - 1) * Number(limit);

    const where: any = { userId };
    if (status) {
      where.status = status;
    }

    const [videos, total] = await Promise.all([
      prisma.video.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          resolutions: true,
          analytics: true,
        },
      }),
      prisma.video.count({ where }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        videos,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          totalPages: Math.ceil(total / Number(limit)),
        },
      },
    });
  } catch (error) {
    console.error('Get videos error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get videos',
    });
  }
}

export async function getVideoById(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    const video = await prisma.video.findFirst({
      where: {
        id,
        userId,
      },
      include: {
        resolutions: true,
        analytics: true,
      },
    });

    if (!video) {
      res.status(404).json({
        success: false,
        message: 'Video not found',
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: { video },
    });
  } catch (error) {
    console.error('Get video error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get video',
    });
  }
}

export async function deleteVideo(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.id;
    const { id } = req.params;

    // Find video
    const video = await prisma.video.findFirst({
      where: {
        id,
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

    // Delete from Cloudinary
    if (video.cloudinaryId) {
      try {
        await deleteVideoFromCloudinary(video.cloudinaryId);
      } catch (error) {
        console.error('Failed to delete from Cloudinary:', error);
      }
    }

    // Delete from database (cascades to resolutions and analytics)
    await prisma.video.delete({
      where: { id },
    });

    res.status(200).json({
      success: true,
      message: 'Video deleted successfully',
    });
  } catch (error) {
    console.error('Delete video error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete video',
    });
  }
}

export async function updateVideo(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user!.id;
    const { id } = req.params;
    const { title, description } = req.body;

    // Check ownership
    const existingVideo = await prisma.video.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!existingVideo) {
      res.status(404).json({
        success: false,
        message: 'Video not found',
      });
      return;
    }

    // Update video
    const video = await prisma.video.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(description !== undefined && { description }),
      },
      include: {
        resolutions: true,
        analytics: true,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Video updated successfully',
      data: { video },
    });
  } catch (error) {
    console.error('Update video error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update video',
    });
  }
}
