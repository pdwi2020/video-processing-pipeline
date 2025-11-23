import axios from 'axios';
import prisma from '../config/database.js';

interface MlJobData {
  videoId: string;
  videoUrl: string;
}

export async function analyzeVideo(job: any): Promise<any> {
  const data: MlJobData = job.data;
  const { videoId, videoUrl } = data;

  console.log(`🤖 Starting ML analysis for video ${videoId}`);

  try {
    // Update job status
    await prisma.job.updateMany({
      where: { videoId, type: 'ML_ANALYSIS' },
      data: { status: 'ACTIVE', startedAt: new Date() },
    });

    const mlServiceUrl = process.env.ML_SERVICE_URL || 'http://localhost:8000';

    // Call ML service for object detection
    console.log('📡 Calling ML service for object detection...');
    const objectDetectionResponse = await axios.post(
      `${mlServiceUrl}/api/detect`,
      { video_url: videoUrl },
      { timeout: 300000 } // 5 minute timeout
    );

    const objectDetectionResult = objectDetectionResponse.data;

    // Call ML service for scene analysis
    console.log('📡 Calling ML service for scene analysis...');
    const sceneAnalysisResponse = await axios.post(
      `${mlServiceUrl}/api/analyze-scenes`,
      { video_url: videoUrl },
      { timeout: 300000 }
    );

    const sceneAnalysisResult = sceneAnalysisResponse.data;

    // Call ML service for NSFW detection
    console.log('📡 Calling ML service for NSFW detection...');
    const nsfwDetectionResponse = await axios.post(
      `${mlServiceUrl}/api/nsfw-check`,
      { video_url: videoUrl },
      { timeout: 300000 }
    );

    const nsfwResult = nsfwDetectionResponse.data;

    // Save analytics to database
    await prisma.analytics.create({
      data: {
        videoId,
        objects: objectDetectionResult.objects || [],
        objectCounts: objectDetectionResult.object_counts || {},
        scenes: sceneAnalysisResult.scenes || [],
        dominantColors: sceneAnalysisResult.dominant_colors || [],
        nsfwScore: nsfwResult.nsfw_score || 0,
        isNsfw: nsfwResult.is_nsfw || false,
        processingTime:
          (objectDetectionResult.processing_time || 0) +
          (sceneAnalysisResult.processing_time || 0) +
          (nsfwResult.processing_time || 0),
        framesAnalyzed: objectDetectionResult.frames_analyzed || 0,
      },
    });

    // Update job status
    await prisma.job.updateMany({
      where: { videoId, type: 'ML_ANALYSIS' },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        result: {
          objectDetection: objectDetectionResult,
          sceneAnalysis: sceneAnalysisResult,
          nsfwDetection: nsfwResult,
        },
      },
    });

    console.log(`✅ ML analysis completed for video ${videoId}`);

    return {
      success: true,
      analytics: {
        objectDetection: objectDetectionResult,
        sceneAnalysis: sceneAnalysisResult,
        nsfwDetection: nsfwResult,
      },
    };
  } catch (error: any) {
    console.error(`❌ ML analysis failed for video ${videoId}:`, error);

    // Update job status
    await prisma.job.updateMany({
      where: { videoId, type: 'ML_ANALYSIS' },
      data: {
        status: 'FAILED',
        failedAt: new Date(),
        error: error.message || 'ML service error',
      },
    });

    throw error;
  }
}
