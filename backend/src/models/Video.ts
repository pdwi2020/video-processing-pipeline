import { PrismaClient, Video as PrismaVideo, VideoStatus } from '@prisma/client';

const prisma = new PrismaClient();

export interface CreateVideoInput {
  userId: string;
  title: string;
  description?: string;
  filename: string;
  originalUrl: string;
  size: number;
  format: string;
  duration?: number;
}

export interface UpdateVideoInput {
  title?: string;
  description?: string;
  status?: VideoStatus;
  cloudinaryId?: string;
  thumbnailUrl?: string;
  duration?: number;
}

export class VideoModel {
  /**
   * Create a new video entry
   */
  static async create(data: CreateVideoInput): Promise<PrismaVideo> {
    return prisma.video.create({
      data: {
        ...data,
        status: 'UPLOADING',
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Find video by ID
   */
  static async findById(id: string): Promise<PrismaVideo | null> {
    return prisma.video.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
        resolutions: true,
        analytics: true,
      },
    });
  }

  /**
   * Find all videos by user ID
   */
  static async findByUserId(userId: string, limit: number = 50, offset: number = 0) {
    const [videos, total] = await Promise.all([
      prisma.video.findMany({
        where: { userId },
        skip: offset,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          resolutions: true,
          analytics: true,
        },
      }),
      prisma.video.count({ where: { userId } }),
    ]);

    return { videos, total, limit, offset };
  }

  /**
   * Update video
   */
  static async update(id: string, data: UpdateVideoInput): Promise<PrismaVideo> {
    return prisma.video.update({
      where: { id },
      data,
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
        resolutions: true,
        analytics: true,
      },
    });
  }

  /**
   * Update video status
   */
  static async updateStatus(id: string, status: VideoStatus): Promise<PrismaVideo> {
    return prisma.video.update({
      where: { id },
      data: { status },
    });
  }

  /**
   * Delete video
   */
  static async delete(id: string): Promise<void> {
    await prisma.video.delete({
      where: { id },
    });
  }

  /**
   * Add resolution to video
   */
  static async addResolution(
    videoId: string,
    quality: string,
    url: string,
    size: number,
    bitrate: number,
    codec: string
  ) {
    return prisma.resolution.create({
      data: {
        videoId,
        quality,
        url,
        size,
        bitrate,
        codec,
      },
    });
  }

  /**
   * Add analytics to video
   */
  static async addAnalytics(
    videoId: string,
    data: {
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
    return prisma.analytics.create({
      data: {
        videoId,
        ...data,
      },
    });
  }

  /**
   * Find videos by status
   */
  static async findByStatus(status: VideoStatus, limit: number = 20) {
    return prisma.video.findMany({
      where: { status },
      take: limit,
      orderBy: { createdAt: 'asc' },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Search videos
   */
  static async search(query: string, limit: number = 20) {
    return prisma.video.findMany({
      where: {
        OR: [
          { title: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
        ],
        status: 'COMPLETED',
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
        resolutions: true,
      },
    });
  }

  /**
   * Get video statistics for user
   */
  static async getUserStats(userId: string) {
    const [totalVideos, totalSize, byStatus] = await Promise.all([
      prisma.video.count({ where: { userId } }),
      prisma.video.aggregate({
        where: { userId },
        _sum: { size: true },
      }),
      prisma.video.groupBy({
        by: ['status'],
        where: { userId },
        _count: true,
      }),
    ]);

    return {
      totalVideos,
      totalSize: totalSize._sum.size || 0,
      byStatus: byStatus.reduce((acc, { status, _count }) => {
        acc[status] = _count;
        return acc;
      }, {} as Record<string, number>),
    };
  }
}

export default VideoModel;
