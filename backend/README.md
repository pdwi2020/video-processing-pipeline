# Backend API - Video Processing Pipeline

Express API Gateway for the distributed video processing pipeline.

## Features

- RESTful API for video upload and management
- JWT authentication
- BullMQ job queue integration
- Cloudinary video storage
- PostgreSQL database with Prisma ORM
- Redis for queue management
- File upload with validation
- Rate limiting
- Error handling

## Tech Stack

- Node.js 20+
- Express.js
- TypeScript
- Prisma ORM
- PostgreSQL
- Redis
- BullMQ
- Cloudinary SDK
- JWT authentication

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` with your credentials:
- PostgreSQL connection string (Supabase)
- Redis URL (Upstash)
- Cloudinary credentials
- JWT secret

### 3. Set up database

```bash
# Generate Prisma client
npm run prisma:generate

# Run migrations
npm run prisma:migrate

# (Optional) Open Prisma Studio
npm run prisma:studio
```

### 4. Start development server

```bash
npm run dev
```

The API will be available at `http://localhost:3000`

## API Endpoints

### Authentication

#### POST /api/v1/auth/register
Register a new user

**Request:**
```json
{
  "email": "user@example.com",
  "username": "johndoe",
  "password": "password123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "username": "johndoe",
      "createdAt": "2025-01-01T00:00:00.000Z"
    },
    "token": "jwt-token"
  }
}
```

#### POST /api/v1/auth/login
Login user

**Request:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

#### GET /api/v1/auth/profile
Get current user profile (requires authentication)

### Videos

All video endpoints require authentication via `Authorization: Bearer <token>` header.

#### POST /api/v1/videos/upload
Upload a new video

**Request:**
- Content-Type: `multipart/form-data`
- Fields:
  - `video`: Video file (required)
  - `title`: Video title (optional)
  - `description`: Video description (optional)

**Response:**
```json
{
  "success": true,
  "message": "Video uploaded successfully and queued for processing",
  "data": {
    "video": {
      "id": "uuid",
      "title": "My Video",
      "status": "QUEUED",
      "originalUrl": "cloudinary-url",
      "thumbnailUrl": "thumbnail-url"
    }
  }
}
```

#### GET /api/v1/videos
Get all videos for authenticated user

**Query Parameters:**
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 10)
- `status`: Filter by status (optional)

#### GET /api/v1/videos/:id
Get single video by ID

#### PATCH /api/v1/videos/:id
Update video metadata

**Request:**
```json
{
  "title": "Updated Title",
  "description": "Updated Description"
}
```

#### DELETE /api/v1/videos/:id
Delete video

### Jobs

#### GET /api/v1/jobs/video/:videoId
Get all jobs for a video

#### POST /api/v1/jobs/:jobId/retry
Retry a failed job

#### GET /api/v1/jobs/stats/queues
Get queue statistics

**Response:**
```json
{
  "success": true,
  "data": {
    "transcode": {
      "waiting": 5,
      "active": 2,
      "completed": 100,
      "failed": 3
    },
    "thumbnail": { ... },
    "mlAnalysis": { ... }
  }
}
```

## Database Schema

### User
- id (UUID, PK)
- email (unique)
- username (unique)
- password (hashed)
- createdAt, updatedAt

### Video
- id (UUID, PK)
- userId (FK to User)
- title, description
- filename, originalUrl
- cloudinaryId, thumbnailUrl
- duration, size, format
- status (UPLOADING | QUEUED | PROCESSING | COMPLETED | FAILED)
- createdAt, updatedAt

### Resolution
- id (UUID, PK)
- videoId (FK to Video)
- quality (360p, 480p, 720p, 1080p)
- url, size, bitrate, codec

### Analytics
- id (UUID, PK)
- videoId (FK to Video, unique)
- objects (JSON)
- scenes (JSON)
- nsfwScore, isNsfw
- processingTime, framesAnalyzed

### Job
- id (UUID, PK)
- type (TRANSCODE | THUMBNAIL | ML_ANALYSIS)
- videoId
- status (PENDING | ACTIVE | COMPLETED | FAILED | DELAYED | STUCK)
- priority, attempts, maxAttempts
- data (JSON), result (JSON), error
- Timestamps: createdAt, startedAt, completedAt, failedAt

## Error Handling

All endpoints return consistent error responses:

```json
{
  "success": false,
  "message": "Error message",
  "errors": [] // Validation errors if applicable
}
```

HTTP Status Codes:
- 200: Success
- 201: Created
- 400: Bad Request
- 401: Unauthorized
- 403: Forbidden
- 404: Not Found
- 500: Internal Server Error

## Security

- Helmet.js for security headers
- CORS configuration
- Rate limiting (100 requests per 15 minutes)
- JWT authentication
- File type and size validation
- Secure password hashing with bcrypt

## Development

```bash
# Start development server with hot reload
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Database commands
npm run prisma:generate  # Generate Prisma client
npm run prisma:migrate   # Run migrations
npm run prisma:studio    # Open Prisma Studio
```

## Production Deployment

### Railway (Recommended)

1. Create new project on Railway
2. Add PostgreSQL and Redis services
3. Connect GitHub repository
4. Set environment variables
5. Deploy

### Environment Variables

Required in production:
- `NODE_ENV=production`
- `DATABASE_URL`
- `REDIS_URL`
- `CLOUDINARY_*` credentials
- `JWT_SECRET`
- `CORS_ORIGIN`

## Architecture

```
Client
  ↓
Express API
  ↓
├─ Controllers (business logic)
├─ Services (Cloudinary, queue)
├─ Middleware (auth, validation)
├─ Routes
└─ Config
    ├─ Database (Prisma)
    ├─ Redis
    ├─ Cloudinary
    └─ Queue (BullMQ)
```

## License

MIT
