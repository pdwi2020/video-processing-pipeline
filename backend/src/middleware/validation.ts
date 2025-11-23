import { Request, Response, NextFunction } from 'express';
import { validationResult, ValidationChain } from 'express-validator';

export function validate(validations: ValidationChain[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    await Promise.all(validations.map((validation) => validation.run(req)));

    const errors = validationResult(req);
    if (errors.isEmpty()) {
      return next();
    }

    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array(),
    });
  };
}

export function validateVideoUpload(req: Request, res: Response, next: NextFunction) {
  if (!req.files || !req.files.video) {
    return res.status(400).json({
      success: false,
      message: 'No video file provided',
    });
  }

  const video = req.files.video;

  if (Array.isArray(video)) {
    return res.status(400).json({
      success: false,
      message: 'Multiple files not supported',
    });
  }

  // Check file size
  const maxSize = parseInt(process.env.MAX_FILE_SIZE || '524288000'); // 500MB
  if (video.size > maxSize) {
    return res.status(400).json({
      success: false,
      message: `File too large. Maximum size is ${maxSize / 1048576}MB`,
    });
  }

  // Check file type
  const allowedFormats = (process.env.ALLOWED_VIDEO_FORMATS || 'mp4,avi,mov,mkv,webm').split(',');
  const fileExt = video.name.split('.').pop()?.toLowerCase();

  if (!fileExt || !allowedFormats.includes(fileExt)) {
    return res.status(400).json({
      success: false,
      message: `Invalid file format. Allowed formats: ${allowedFormats.join(', ')}`,
    });
  }

  next();
}
