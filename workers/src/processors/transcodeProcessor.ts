import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import cloudinary from '../config/cloudinary.js';
import prisma from '../config/database.js';

interface TranscodeJobData {
  videoId: string;
  cloudinaryId: string;
  originalUrl: string;
}

interface ResolutionConfig {
  quality: string;
  width: number;
  height: number;
  videoBitrate: string;
  audioBitrate: string;
}

const RESOLUTIONS: ResolutionConfig[] = [
  { quality: '360p', width: 640, height: 360, videoBitrate: '800k', audioBitrate: '96k' },
  { quality: '480p', width: 854, height: 480, videoBitrate: '1400k', audioBitrate: '128k' },
  { quality: '720p', width: 1280, height: 720, videoBitrate: '2800k', audioBitrate: '128k' },
  { quality: '1080p', width: 1920, height: 1080, videoBitrate: '5000k', audioBitrate: '192k' },
];

export async function transcodeVideo(job: any): Promise<any> {
  const data: TranscodeJobData = job.data;
  const { videoId, originalUrl } = data;

  console.log(`🎬 Starting transcode for video ${videoId}`);

  try {
    // Update video status
    await prisma.video.update({
      where: { id: videoId },
      data: { status: 'PROCESSING' },
    });

    // Update job status
    await prisma.job.updateMany({
      where: { videoId, type: 'TRANSCODE' },
      data: { status: 'ACTIVE', startedAt: new Date() },
    });

    const tmpDir = '/tmp';
    const results: any[] = [];

    // Get video metadata
    const metadata = await getVideoMetadata(originalUrl);

    // Transcode to each resolution
    for (const resolution of RESOLUTIONS) {
      // Skip if original video resolution is lower
      if (metadata.height && metadata.height < resolution.height) {
        console.log(`⏭️ Skipping ${resolution.quality} (source is ${metadata.height}p)`);
        continue;
      }

      console.log(`📹 Transcoding to ${resolution.quality}...`);

      const outputFilename = `${videoId}_${resolution.quality}_${uuidv4()}.mp4`;
      const outputPath = path.join(tmpDir, outputFilename);

      try {
        // Transcode video
        await transcodeToResolution(originalUrl, outputPath, resolution);

        // Upload to Cloudinary
        const uploadResult = await cloudinary.uploader.upload(outputPath, {
          resource_type: 'video',
          folder: 'video-processing-pipeline/transcoded',
          public_id: `${videoId}_${resolution.quality}`,
          chunk_size: 6000000,
        });

        // Get file size
        const stats = await fs.stat(outputPath);

        // Save resolution to database
        await prisma.resolution.create({
          data: {
            videoId,
            quality: resolution.quality,
            url: uploadResult.secure_url,
            size: stats.size,
            bitrate: parseInt(resolution.videoBitrate.replace('k', '000')),
            codec: 'h264',
          },
        });

        results.push({
          quality: resolution.quality,
          url: uploadResult.secure_url,
          size: stats.size,
        });

        // Clean up temp file
        await fs.unlink(outputPath);

        console.log(`✅ ${resolution.quality} transcoding complete`);
      } catch (error) {
        console.error(`❌ Failed to transcode ${resolution.quality}:`, error);
        // Continue with other resolutions
      }
    }

    // Update video status
    await prisma.video.update({
      where: { id: videoId },
      data: { status: results.length > 0 ? 'COMPLETED' : 'FAILED' },
    });

    // Update job status
    await prisma.job.updateMany({
      where: { videoId, type: 'TRANSCODE' },
      data: {
        status: results.length > 0 ? 'COMPLETED' : 'FAILED',
        completedAt: new Date(),
        result: { resolutions: results },
      },
    });

    console.log(`✅ Transcode job completed for video ${videoId}`);

    return {
      success: true,
      resolutions: results,
    };
  } catch (error: any) {
    console.error(`❌ Transcode job failed for video ${videoId}:`, error);

    // Update video status
    await prisma.video.update({
      where: { id: videoId },
      data: { status: 'FAILED' },
    });

    // Update job status
    await prisma.job.updateMany({
      where: { videoId, type: 'TRANSCODE' },
      data: {
        status: 'FAILED',
        failedAt: new Date(),
        error: error.message,
      },
    });

    throw error;
  }
}

function transcodeToResolution(
  inputUrl: string,
  outputPath: string,
  resolution: ResolutionConfig
): Promise<void> {
  return new Promise((resolve, reject) => {
    ffmpeg(inputUrl)
      .size(`${resolution.width}x${resolution.height}`)
      .videoBitrate(resolution.videoBitrate)
      .audioBitrate(resolution.audioBitrate)
      .videoCodec('libx264')
      .audioCodec('aac')
      .format('mp4')
      .outputOptions([
        '-preset fast',
        '-movflags +faststart', // Enable streaming
        '-pix_fmt yuv420p',
      ])
      .on('start', (commandLine) => {
        console.log(`FFmpeg command: ${commandLine}`);
      })
      .on('progress', (progress) => {
        if (progress.percent) {
          console.log(`Progress: ${Math.round(progress.percent)}%`);
        }
      })
      .on('end', () => {
        resolve();
      })
      .on('error', (err) => {
        reject(err);
      })
      .save(outputPath);
  });
}

function getVideoMetadata(videoUrl: string): Promise<any> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(videoUrl, (err, metadata) => {
      if (err) {
        reject(err);
      } else {
        const videoStream = metadata.streams.find((s) => s.codec_type === 'video');
        resolve({
          duration: metadata.format.duration,
          width: videoStream?.width,
          height: videoStream?.height,
          codec: videoStream?.codec_name,
        });
      }
    });
  });
}
