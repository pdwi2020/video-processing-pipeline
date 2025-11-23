import ffmpeg from 'fluent-ffmpeg';
import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import cloudinary from '../config/cloudinary.js';
import prisma from '../config/database.js';

interface ThumbnailJobData {
  videoId: string;
  cloudinaryId: string;
}

export async function generateThumbnails(job: any): Promise<any> {
  const data: ThumbnailJobData = job.data;
  const { videoId } = data;

  console.log(`🖼️ Starting thumbnail generation for video ${videoId}`);

  try {
    // Update job status
    await prisma.job.updateMany({
      where: { videoId, type: 'THUMBNAIL' },
      data: { status: 'ACTIVE', startedAt: new Date() },
    });

    // Get video
    const video = await prisma.video.findUnique({
      where: { id: videoId },
    });

    if (!video) {
      throw new Error('Video not found');
    }

    const tmpDir = '/tmp';
    const interval = parseInt(process.env.THUMBNAIL_INTERVAL || '10');
    const duration = video.duration || 60;
    const thumbnailCount = Math.min(Math.floor(duration / interval), 10); // Max 10 thumbnails

    const thumbnails: string[] = [];

    // Generate thumbnails at intervals
    for (let i = 0; i < thumbnailCount; i++) {
      const timestamp = i * interval;
      const outputFilename = `thumb_${videoId}_${i}_${uuidv4()}.jpg`;
      const outputPath = path.join(tmpDir, outputFilename);

      try {
        // Extract frame at timestamp
        await extractFrame(video.originalUrl, outputPath, timestamp);

        // Optimize with Sharp
        const optimizedPath = path.join(tmpDir, `opt_${outputFilename}`);
        await sharp(outputPath)
          .resize(640, 360, { fit: 'cover' })
          .jpeg({ quality: 85 })
          .toFile(optimizedPath);

        // Upload to Cloudinary
        const uploadResult = await cloudinary.uploader.upload(optimizedPath, {
          resource_type: 'image',
          folder: 'video-processing-pipeline/thumbnails',
          public_id: `${videoId}_thumb_${i}`,
        });

        thumbnails.push(uploadResult.secure_url);

        // Clean up temp files
        await fs.unlink(outputPath);
        await fs.unlink(optimizedPath);

        console.log(`✅ Thumbnail ${i + 1}/${thumbnailCount} generated`);
      } catch (error) {
        console.error(`❌ Failed to generate thumbnail ${i}:`, error);
        // Continue with other thumbnails
      }
    }

    // Update video with first thumbnail as main
    if (thumbnails.length > 0) {
      await prisma.video.update({
        where: { id: videoId },
        data: { thumbnailUrl: thumbnails[0] },
      });
    }

    // Update job status
    await prisma.job.updateMany({
      where: { videoId, type: 'THUMBNAIL' },
      data: {
        status: thumbnails.length > 0 ? 'COMPLETED' : 'FAILED',
        completedAt: new Date(),
        result: { thumbnails },
      },
    });

    console.log(`✅ Thumbnail generation completed for video ${videoId}`);

    return {
      success: true,
      thumbnails,
    };
  } catch (error: any) {
    console.error(`❌ Thumbnail generation failed for video ${videoId}:`, error);

    // Update job status
    await prisma.job.updateMany({
      where: { videoId, type: 'THUMBNAIL' },
      data: {
        status: 'FAILED',
        failedAt: new Date(),
        error: error.message,
      },
    });

    throw error;
  }
}

function extractFrame(videoUrl: string, outputPath: string, timestamp: number): Promise<void> {
  return new Promise((resolve, reject) => {
    ffmpeg(videoUrl)
      .seekInput(timestamp)
      .frames(1)
      .output(outputPath)
      .on('end', () => {
        resolve();
      })
      .on('error', (err) => {
        reject(err);
      })
      .run();
  });
}
