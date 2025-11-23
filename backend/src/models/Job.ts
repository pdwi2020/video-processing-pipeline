import { PrismaClient, Job as PrismaJob, JobStatus, JobType } from '@prisma/client';

const prisma = new PrismaClient();

export interface CreateJobInput {
  type: JobType;
  videoId: string;
  priority?: number;
  data?: any;
}

export interface UpdateJobInput {
  status?: JobStatus;
  result?: any;
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
  failedAt?: Date;
}

export class JobModel {
  /**
   * Create a new job
   */
  static async create(data: CreateJobInput): Promise<PrismaJob> {
    return prisma.job.create({
      data: {
        type: data.type,
        videoId: data.videoId,
        priority: data.priority || 0,
        data: data.data || {},
        status: 'PENDING',
      },
    });
  }

  /**
   * Find job by ID
   */
  static async findById(id: string): Promise<PrismaJob | null> {
    return prisma.job.findUnique({
      where: { id },
    });
  }

  /**
   * Find jobs by video ID
   */
  static async findByVideoId(videoId: string): Promise<PrismaJob[]> {
    return prisma.job.findMany({
      where: { videoId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Find jobs by status
   */
  static async findByStatus(status: JobStatus, limit: number = 50): Promise<PrismaJob[]> {
    return prisma.job.findMany({
      where: { status },
      take: limit,
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
  }

  /**
   * Find jobs by type and status
   */
  static async findByTypeAndStatus(
    type: JobType,
    status: JobStatus,
    limit: number = 50
  ): Promise<PrismaJob[]> {
    return prisma.job.findMany({
      where: { type, status },
      take: limit,
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
  }

  /**
   * Update job
   */
  static async update(id: string, data: UpdateJobInput): Promise<PrismaJob> {
    return prisma.job.update({
      where: { id },
      data,
    });
  }

  /**
   * Mark job as active
   */
  static async markActive(id: string): Promise<PrismaJob> {
    return this.update(id, {
      status: 'ACTIVE',
      startedAt: new Date(),
    });
  }

  /**
   * Mark job as completed
   */
  static async markCompleted(id: string, result?: any): Promise<PrismaJob> {
    return this.update(id, {
      status: 'COMPLETED',
      result,
      completedAt: new Date(),
    });
  }

  /**
   * Mark job as failed
   */
  static async markFailed(id: string, error: string): Promise<PrismaJob> {
    const job = await this.findById(id);

    if (!job) {
      throw new Error(`Job ${id} not found`);
    }

    const newAttempts = job.attempts + 1;
    const shouldRetry = newAttempts < job.maxAttempts;

    return this.update(id, {
      status: shouldRetry ? 'DELAYED' : 'FAILED',
      error,
      failedAt: shouldRetry ? undefined : new Date(),
    });
  }

  /**
   * Increment job attempts
   */
  static async incrementAttempts(id: string): Promise<PrismaJob> {
    const job = await this.findById(id);

    if (!job) {
      throw new Error(`Job ${id} not found`);
    }

    return prisma.job.update({
      where: { id },
      data: {
        attempts: job.attempts + 1,
      },
    });
  }

  /**
   * Delete job
   */
  static async delete(id: string): Promise<void> {
    await prisma.job.delete({
      where: { id },
    });
  }

  /**
   * Delete jobs by video ID
   */
  static async deleteByVideoId(videoId: string): Promise<void> {
    await prisma.job.deleteMany({
      where: { videoId },
    });
  }

  /**
   * Get job statistics
   */
  static async getStatistics() {
    const [byStatus, byType, recentFailed] = await Promise.all([
      prisma.job.groupBy({
        by: ['status'],
        _count: true,
      }),
      prisma.job.groupBy({
        by: ['type'],
        _count: true,
      }),
      prisma.job.findMany({
        where: { status: 'FAILED' },
        take: 10,
        orderBy: { failedAt: 'desc' },
      }),
    ]);

    return {
      byStatus: byStatus.reduce((acc, { status, _count }) => {
        acc[status] = _count;
        return acc;
      }, {} as Record<string, number>),
      byType: byType.reduce((acc, { type, _count }) => {
        acc[type] = _count;
        return acc;
      }, {} as Record<string, number>),
      recentFailed,
    };
  }

  /**
   * Get pending jobs count
   */
  static async getPendingCount(): Promise<number> {
    return prisma.job.count({
      where: {
        status: {
          in: ['PENDING', 'DELAYED'],
        },
      },
    });
  }

  /**
   * Get active jobs count
   */
  static async getActiveCount(): Promise<number> {
    return prisma.job.count({
      where: { status: 'ACTIVE' },
    });
  }

  /**
   * Retry failed job
   */
  static async retry(id: string): Promise<PrismaJob> {
    return this.update(id, {
      status: 'PENDING',
      error: undefined,
      failedAt: undefined,
    });
  }

  /**
   * Clean up old completed jobs
   */
  static async cleanupOldJobs(olderThanDays: number = 7): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const result = await prisma.job.deleteMany({
      where: {
        status: 'COMPLETED',
        completedAt: {
          lt: cutoffDate,
        },
      },
    });

    return result.count;
  }

  /**
   * Find stuck jobs (active for too long)
   */
  static async findStuckJobs(minutesThreshold: number = 30): Promise<PrismaJob[]> {
    const cutoffDate = new Date();
    cutoffDate.setMinutes(cutoffDate.getMinutes() - minutesThreshold);

    return prisma.job.findMany({
      where: {
        status: 'ACTIVE',
        startedAt: {
          lt: cutoffDate,
        },
      },
    });
  }

  /**
   * Mark stuck jobs
   */
  static async markStuckJobs(minutesThreshold: number = 30): Promise<number> {
    const stuckJobs = await this.findStuckJobs(minutesThreshold);

    await Promise.all(
      stuckJobs.map(job =>
        this.update(job.id, {
          status: 'STUCK',
          error: `Job stuck for more than ${minutesThreshold} minutes`,
        })
      )
    );

    return stuckJobs.length;
  }
}

export default JobModel;
