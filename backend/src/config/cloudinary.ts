import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';

dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export default cloudinary;

// Upload video to Cloudinary
export async function uploadVideoToCloudinary(
  filePath: string,
  options: {
    folder?: string;
    publicId?: string;
    resourceType?: 'video' | 'raw';
    transformation?: any;
  } = {}
) {
  try {
    const result = await cloudinary.uploader.upload(filePath, {
      resource_type: options.resourceType || 'video',
      folder: options.folder || 'videos',
      public_id: options.publicId,
      transformation: options.transformation,
      chunk_size: 6000000, // 6MB chunks for large files
      eager: [
        { width: 300, height: 300, crop: 'pad', format: 'jpg' }, // Thumbnail
      ],
      eager_async: true,
    });

    return {
      cloudinaryId: result.public_id,
      url: result.secure_url,
      thumbnailUrl: result.eager?.[0]?.secure_url || result.secure_url,
      duration: result.duration,
      format: result.format,
      size: result.bytes,
    };
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    throw new Error('Failed to upload video to Cloudinary');
  }
}

// Delete video from Cloudinary
export async function deleteVideoFromCloudinary(publicId: string) {
  try {
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: 'video',
      invalidate: true,
    });
    return result;
  } catch (error) {
    console.error('Cloudinary delete error:', error);
    throw new Error('Failed to delete video from Cloudinary');
  }
}

// Generate video thumbnail
export async function generateThumbnail(publicId: string, timestamp: number = 0) {
  try {
    const url = cloudinary.url(publicId, {
      resource_type: 'video',
      start_offset: timestamp,
      format: 'jpg',
      transformation: [
        { width: 640, height: 360, crop: 'fill' },
        { quality: 'auto' },
      ],
    });
    return url;
  } catch (error) {
    console.error('Thumbnail generation error:', error);
    throw new Error('Failed to generate thumbnail');
  }
}
