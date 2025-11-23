import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';
import fs from 'fs';
import { Readable } from 'stream';

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export interface UploadVideoOptions {
  folder?: string;
  resourceType?: 'video' | 'raw' | 'image' | 'auto';
  publicId?: string;
  overwrite?: boolean;
  tags?: string[];
}

export interface UploadResult {
  publicId: string;
  url: string;
  secureUrl: string;
  format: string;
  duration: number;
  width: number;
  height: number;
  size: number;
  resourceType: string;
}

export class CloudinaryService {
  /**
   * Upload video file to Cloudinary
   */
  static async uploadVideo(
    filePath: string,
    options: UploadVideoOptions = {}
  ): Promise<UploadResult> {
    try {
      const result: UploadApiResponse = await cloudinary.uploader.upload(filePath, {
        resource_type: 'video',
        folder: options.folder || 'videos',
        public_id: options.publicId,
        overwrite: options.overwrite ?? false,
        tags: options.tags || [],
        eager: [
          // Generate thumbnail
          { width: 300, height: 300, crop: 'pad', format: 'jpg' },
        ],
        eager_async: true,
      });

      return this.mapUploadResponse(result);
    } catch (error: any) {
      console.error('Cloudinary upload error:', error);
      throw new Error(`Failed to upload video: ${error.message}`);
    }
  }

  /**
   * Upload video from stream
   */
  static async uploadFromStream(
    stream: Readable,
    options: UploadVideoOptions = {}
  ): Promise<UploadResult> {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          resource_type: 'video',
          folder: options.folder || 'videos',
          public_id: options.publicId,
          overwrite: options.overwrite ?? false,
          tags: options.tags || [],
        },
        (error, result) => {
          if (error) {
            reject(new Error(`Failed to upload video stream: ${error.message}`));
          } else if (result) {
            resolve(this.mapUploadResponse(result));
          }
        }
      );

      stream.pipe(uploadStream);
    });
  }

  /**
   * Upload video from buffer
   */
  static async uploadFromBuffer(
    buffer: Buffer,
    options: UploadVideoOptions = {}
  ): Promise<UploadResult> {
    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          resource_type: 'video',
          folder: options.folder || 'videos',
          public_id: options.publicId,
          overwrite: options.overwrite ?? false,
          tags: options.tags || [],
        },
        (error, result) => {
          if (error) {
            reject(new Error(`Failed to upload video buffer: ${error.message}`));
          } else if (result) {
            resolve(this.mapUploadResponse(result));
          }
        }
      );

      const readable = Readable.from(buffer);
      readable.pipe(uploadStream);
    });
  }

  /**
   * Generate signed upload URL (for direct browser upload)
   */
  static generateUploadSignature(
    publicId: string,
    timestamp: number = Math.floor(Date.now() / 1000)
  ): { signature: string; timestamp: number; apiKey: string; cloudName: string } {
    const signature = cloudinary.utils.api_sign_request(
      {
        timestamp,
        public_id: publicId,
        folder: 'videos',
      },
      process.env.CLOUDINARY_API_SECRET!
    );

    return {
      signature,
      timestamp,
      apiKey: process.env.CLOUDINARY_API_KEY!,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME!,
    };
  }

  /**
   * Delete video from Cloudinary
   */
  static async deleteVideo(publicId: string): Promise<void> {
    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: 'video',
        invalidate: true,
      });
    } catch (error: any) {
      console.error('Cloudinary delete error:', error);
      throw new Error(`Failed to delete video: ${error.message}`);
    }
  }

  /**
   * Get video information
   */
  static async getVideoInfo(publicId: string): Promise<any> {
    try {
      return await cloudinary.api.resource(publicId, {
        resource_type: 'video',
      });
    } catch (error: any) {
      console.error('Cloudinary get info error:', error);
      throw new Error(`Failed to get video info: ${error.message}`);
    }
  }

  /**
   * Generate transformation URL for video
   */
  static getTransformedUrl(
    publicId: string,
    options: {
      width?: number;
      height?: number;
      quality?: string | number;
      format?: string;
      crop?: string;
    } = {}
  ): string {
    return cloudinary.url(publicId, {
      resource_type: 'video',
      transformation: [
        {
          width: options.width,
          height: options.height,
          quality: options.quality || 'auto',
          format: options.format,
          crop: options.crop || 'limit',
        },
      ],
      secure: true,
    });
  }

  /**
   * Generate HLS streaming URL
   */
  static getStreamingUrl(publicId: string, quality: string = 'auto'): string {
    return cloudinary.url(publicId, {
      resource_type: 'video',
      streaming_profile: 'hd',
      format: 'm3u8',
      quality,
      secure: true,
    });
  }

  /**
   * Generate thumbnail URL
   */
  static getThumbnailUrl(
    publicId: string,
    options: {
      width?: number;
      height?: number;
      crop?: string;
      gravity?: string;
      startOffset?: string;
    } = {}
  ): string {
    return cloudinary.url(publicId, {
      resource_type: 'video',
      transformation: [
        {
          width: options.width || 300,
          height: options.height || 300,
          crop: options.crop || 'fill',
          gravity: options.gravity || 'auto',
          start_offset: options.startOffset || '0',
          format: 'jpg',
        },
      ],
      secure: true,
    });
  }

  /**
   * List videos in folder
   */
  static async listVideos(folder: string = 'videos', maxResults: number = 100) {
    try {
      const result = await cloudinary.api.resources({
        type: 'upload',
        resource_type: 'video',
        prefix: folder,
        max_results: maxResults,
      });

      return result.resources;
    } catch (error: any) {
      console.error('Cloudinary list error:', error);
      throw new Error(`Failed to list videos: ${error.message}`);
    }
  }

  /**
   * Generate multiple resolution URLs
   */
  static getMultiResolutionUrls(publicId: string): Record<string, string> {
    const resolutions = [
      { key: '360p', width: 640, height: 360 },
      { key: '480p', width: 854, height: 480 },
      { key: '720p', width: 1280, height: 720 },
      { key: '1080p', width: 1920, height: 1080 },
    ];

    return resolutions.reduce((acc, { key, width, height }) => {
      acc[key] = this.getTransformedUrl(publicId, {
        width,
        height,
        quality: 'auto:good',
        format: 'mp4',
      });
      return acc;
    }, {} as Record<string, string>);
  }

  /**
   * Upload progress tracking (for large files)
   */
  static async uploadWithProgress(
    filePath: string,
    onProgress: (progress: number) => void,
    options: UploadVideoOptions = {}
  ): Promise<UploadResult> {
    const stats = fs.statSync(filePath);
    const fileSize = stats.size;
    let uploadedBytes = 0;

    const stream = fs.createReadStream(filePath);

    stream.on('data', (chunk) => {
      uploadedBytes += chunk.length;
      const progress = Math.round((uploadedBytes / fileSize) * 100);
      onProgress(progress);
    });

    return this.uploadFromStream(stream, options);
  }

  /**
   * Helper to map Cloudinary response to our format
   */
  private static mapUploadResponse(result: UploadApiResponse): UploadResult {
    return {
      publicId: result.public_id,
      url: result.url,
      secureUrl: result.secure_url,
      format: result.format,
      duration: result.duration || 0,
      width: result.width,
      height: result.height,
      size: result.bytes,
      resourceType: result.resource_type,
    };
  }
}

export default CloudinaryService;
