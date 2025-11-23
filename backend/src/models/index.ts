export { VideoModel, CreateVideoInput, UpdateVideoInput } from './Video';
export { UserModel, CreateUserInput, UserWithoutPassword } from './User';
export { JobModel, CreateJobInput, UpdateJobInput } from './Job';

// Re-export Prisma types for convenience
export {
  Video,
  User,
  Job,
  Resolution,
  Analytics,
  VideoStatus,
  JobType,
  JobStatus,
} from '@prisma/client';
