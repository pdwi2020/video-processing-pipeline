import { VideoModel, CreateVideoInput, UpdateVideoInput, VideoStatus } from '../models';
import { CloudinaryService } from './cloudinaryService';
import { QueueService } from './queueService';
import { Video } from '@prisma/client';

export interface CreateVideoServiceInput extends Omit<CreateVideoInput, 'originalUrl'> {
  file?: Express.Multer.File;
  fileBuffer?: Buffer;
  filePath?: string;
}

export interface VideoProcessingOptions {
  transcodeResolutions?: string[];
  generateThumbnails?: boolean;
  runMLAnalysis?: boolean;
  priority?: number;
}

export class VideoService {
  /**
   * Create and upload video
   */
  static async createAndUploadVideo(
    input: CreateVideoServiceInput,
    processingOptions?: VideoProcessingOptions
  ): Promise<Video> {
    try {
      // Upload to Cloudinary
      let uploadResult;

      if (input.file) {
        uploadResult = await CloudinaryService.uploadFromBuffer(
          input.file.buffer,
          {
            folder: `users/${input.userId}/videos`,
            publicId: input.filename,
          }
        );
      } else if (input.fileBuffer) {
        uploadResult = await CloudinaryService.uploadFromBuffer(
          input.fileBuffer,
          {
            folder: `users/${input.userId}/videos`,
            publicId: input.filename,
          }
        );
      } else if (input.filePath) {
        uploadResult = await CloudinaryService.uploadVideo(
          input.filePath,
          {
            folder: `users/${input.userId}/videos`,
            publicId: input.filename,
          }
        );
      } else {
        throw new Error('No file provided for upload');
      }

      // Create video record in database
      const video = await VideoModel.create({
        userId: input.userId,
        title: input.title,
        description: input.description,
        filename: input.filename,
        originalUrl: uploadResult.secureUrl,
        size: input.size,
        format: input.format,
        duration: uploadResult.duration,
      });

      // Update with Cloudinary info
      await VideoModel.update(video.id, {
        cloudinaryId: uploadResult.publicId,
        status: 'QUEUED' as VideoStatus,
      });

      // Add processing jobs to queue
      await QueueService.addVideoProcessingPipeline(
        {
          videoId: video.id,
          userId: input.userId,
          originalUrl: uploadResult.secureUrl,
          cloudinaryId: uploadResult.publicId,
          filename: input.filename,
          format: input.format,
          size: input.size,
          duration: uploadResult.duration,
        },
        {
          transcodeResolutions: processingOptions?.transcodeResolutions || ['360p', '480p', '720p', '1080p'],
          generateThumbnails: processingOptions?.generateThumbnails !== false,
          runMLAnalysis: processingOptions?.runMLAnalysis !== false,
          priority: processingOptions?.priority || 0,
        }
      );

      console.log(`✅ Video created and queued for processing: ${video.id}`);

      return VideoModel.findById(video.id) as Promise<Video>;
    } catch (error: any) {
      console.error('Error creating video:', error);
      throw new Error(`Failed to create video: ${error.message}`);
    }
  }

  /**
   * Get video by ID with all details
   */
  static async getVideoById(videoId: string): Promise<Video | null> {
    return VideoModel.findById(videoId);
  }

  /**
   * Get user videos with pagination
   */
  static async getUserVideos(userId: string, limit: number = 50, offset: number = 0) {
    return VideoModel.findByUserId(userId, limit, offset);
  }

  /**
   * Update video
   */
  static async updateVideo(videoId: string, data: UpdateVideoInput): Promise<Video> {
    return VideoModel.update(videoId, data);
  }

  /**
   * Delete video (including Cloudinary files)
   */
  static async deleteVideo(videoId: string): Promise<void> {
    const video = await VideoModel.findById(videoId);

    if (!video) {
      throw new Error('Video not found');
    }

    // Delete from Cloudinary if exists
    if (video.cloudinaryId) {
      try {
        await CloudinaryService.deleteVideo(video.cloudinaryId);
        console.log(`✅ Deleted video from Cloudinary: ${video.cloudinaryId}`);
      } catch (error) {
        console.error('Error deleting from Cloudinary:', error);
        // Continue with database deletion even if Cloudinary fails
      }
    }

    // Delete from database
    await VideoModel.delete(videoId);

    console.log(`✅ Video deleted: ${videoId}`);
  }

  /**
   * Search videos
   */
  static async searchVideos(query: string, limit: number = 20) {
    return VideoModel.search(query, limit);
  }

  /**
   * Get video statistics for user
   */
  static async getUserVideoStats(userId: string) {
    return VideoModel.getUserStats(userId);
  }

  /**
   * Get video streaming URLs
   */
  static async getVideoStreamingUrls(videoId: string) {
    const video = await VideoModel.findById(videoId);

    if (!video || !video.cloudinaryId) {
      throw new Error('Video not found or not processed');
    }

    // Get HLS streaming URL
    const hlsUrl = CloudinaryService.getStreamingUrl(video.cloudinaryId, 'auto');

    // Get multiple resolution URLs
    const resolutionUrls = CloudinaryService.getMultiResolutionUrls(video.cloudinaryId);

    // Get thumbnail URL
    const thumbnailUrl = video.thumbnailUrl || CloudinaryService.getThumbnailUrl(video.cloudinaryId);

    return {
      hlsUrl,
      resolutionUrls,
      thumbnailUrl,
      originalUrl: video.originalUrl,
    };
  }

  /**
   * Generate video thumbnail
   */
  static async generateThumbnail(
    videoId: string,
    options?: {
      width?: number;
      height?: number;
      startOffset?: string;
    }
  ): Promise<string> {
    const video = await VideoModel.findById(videoId);

    if (!video || !video.cloudinaryId) {
      throw new Error('Video not found or not processed');
    }

    const thumbnailUrl = CloudinaryService.getThumbnailUrl(video.cloudinaryId, options);

    // Update video with thumbnail URL
    await VideoModel.update(videoId, {
      thumbnailUrl,
    });

    return thumbnailUrl;
  }

  /**
   * Update video processing status
   */
  static async updateProcessingStatus(videoId: string, status: VideoStatus): Promise<Video> {
    return VideoModel.updateStatus(videoId, status);
  }

  /**
   * Add processed resolution to video
   */
  static async addResolution(
    videoId: string,
    quality: string,
    url: string,
    size: number,
    bitrate: number,
    codec: string
  ) {
    return VideoModel.addResolution(videoId, quality, url, size, bitrate, codec);
  }

  /**
   * Add ML analytics to video
   */
  static async addAnalytics(
    videoId: string,
    analytics: {
      objects: any;
      objectCounts: any;
      scenes: any;
      dominantColors: any;
      nsfwScore?: number;
      isNsfw?: boolean;
      processingTime: number;
      framesAnalyzed: number;
    }
  ) {
    return VideoModel.addAnalytics(videoId, analytics);
  }

  /**
   * Get videos by processing status
   */
  static async getVideosByStatus(status: VideoStatus, limit: number = 20) {
    return VideoModel.findByStatus(status, limit);
  }

  /**
   * Reprocess video (add back to queue)
   */
  static async reprocessVideo(
    videoId: string,
    processingOptions?: VideoProcessingOptions
  ): Promise<void> {
    const video = await VideoModel.findById(videoId);

    if (!video) {
      throw new Error('Video not found');
    }

    if (!video.cloudinaryId) {
      throw new Error('Video not uploaded to Cloudinary');
    }

    // Update status to queued
    await VideoModel.updateStatus(videoId, 'QUEUED' as VideoStatus);

    // Add back to processing queue
    await QueueService.addVideoProcessingPipeline(
      {
        videoId: video.id,
        userId: video.userId,
        originalUrl: video.originalUrl,
        cloudinaryId: video.cloudinaryId,
        filename: video.filename,
        format: video.format,
        size: video.size,
        duration: video.duration || undefined,
      },
      {
        transcodeResolutions: processingOptions?.transcodeResolutions || ['360p', '480p', '720p', '1080p'],
        generateThumbnails: processingOptions?.generateThumbnails !== false,
        runMLAnalysis: processingOptions?.runMLAnalysis !== false,
        priority: processingOptions?.priority || 0,
      }
    );

    console.log(`✅ Video requeued for processing: ${videoId}`);
  }

  /**
   * Get video analytics
   */
  static async getVideoAnalytics(videoId: string) {
    const video = await VideoModel.findById(videoId);

    if (!video) {
      throw new Error('Video not found');
    }

    return video.analytics;
  }

  /**
   * Bulk delete videos
   */
  static async bulkDeleteVideos(videoIds: string[]): Promise<void> {
    await Promise.all(videoIds.map(id => this.deleteVideo(id)));
    console.log(`✅ Bulk deleted ${videoIds.length} videos`);
  }

  /**
   * Get recent videos (public feed)
   */
  static async getRecentVideos(limit: number = 20) {
    return VideoModel.findByStatus('COMPLETED' as VideoStatus, limit);
  }
}

export default VideoService;
