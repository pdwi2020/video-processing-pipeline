# Quick Start Guide - Video Processing Pipeline

Get your distributed video processing platform running in **15 minutes**.

## Prerequisites

- Node.js 20+
- Python 3.11+
- FFmpeg installed (`brew install ffmpeg` on Mac)
- PostgreSQL database (Supabase free tier)
- Redis (Upstash free tier or local)
- Cloudinary account (25GB free)

## Option 1: Docker (Easiest)

```bash
# 1. Configure environment
cp .env.example .env
# Edit .env with your credentials

# 2. Start all services
docker-compose up -d

# 3. View logs
docker-compose logs -f

# Access:
# - Frontend: http://localhost:5173
# - Backend API: http://localhost:3000
# - ML Service: http://localhost:8000
```

## Option 2: Manual Setup

### 1. Install Dependencies

```bash
# Install all dependencies
npm run install:all

# Install Python dependencies
cd ml-service
python3 -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
cd ..
```

### 2. Configure Environment

```bash
# Backend
cp backend/.env.example backend/.env

# Workers
cp workers/.env.example workers/.env

# ML Service
cp ml-service/.env.example ml-service/.env

# Frontend
cp frontend/.env.example frontend/.env
```

Edit each `.env` file with your credentials:

**Get Supabase PostgreSQL (Free)**:
1. Go to https://supabase.com
2. Create project
3. Get connection string from Settings → Database

**Get Upstash Redis (Free)**:
1. Go to https://upstash.com
2. Create database
3. Copy Redis URL

**Get Cloudinary (25GB Free)**:
1. Go to https://cloudinary.com
2. Sign up
3. Get credentials from Dashboard

### 3. Set Up Database

```bash
cd backend
npx prisma generate
npx prisma migrate dev
cd ..
```

### 4. Start Services

```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Workers
cd workers && npm run dev

# Terminal 3 - ML Service
cd ml-service
source venv/bin/activate
python main.py

# Terminal 4 - Frontend
cd frontend && npm run dev
```

Or start all at once:
```bash
npm run dev
```

## Access the Application

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3000
- **ML Service**: http://localhost:8000

## First Steps

1. **Register**: Create an account at http://localhost:5173/register
2. **Login**: Sign in with your credentials
3. **Upload Video**: Click "Upload Video" and select a video file
4. **Watch Processing**: Video will be queued for:
   - Multi-resolution transcoding (360p, 480p, 720p, 1080p)
   - Thumbnail generation
   - ML analysis (object detection, scene analysis)
5. **View Results**: Click on video to see all resolutions and analytics

## Verify Services

### Backend API
```bash
curl http://localhost:3000/health
# Should return: {"status":"healthy","timestamp":"..."}
```

### ML Service
```bash
curl http://localhost:8000/health
# Should return: {"status":"healthy","models_loaded":{...}}
```

### Queue Stats
```bash
curl http://localhost:3000/api/v1/jobs/stats/queues \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## Troubleshooting

### FFmpeg not found
```bash
# Mac
brew install ffmpeg

# Ubuntu/Debian
sudo apt-get install ffmpeg

# Windows
Download from: https://ffmpeg.org/download.html
```

### Port already in use
```bash
# Kill process on port 3000 (Mac/Linux)
lsof -ti:3000 | xargs kill -9

# Or change PORT in .env files
```

### Database connection failed
- Check DATABASE_URL is correct
- Ensure PostgreSQL is running
- For Supabase: Check Network Access settings

### Redis connection failed
- Check REDIS_URL is correct
- Ensure Redis is running (docker-compose includes Redis)

### Worker not processing
```bash
# Check queue status
docker-compose logs workers

# Check Redis connection
redis-cli -u $REDIS_URL ping
```

## Architecture Overview

```
┌─────────────┐
│  Next.js    │  ← User uploads video
│  Frontend   │
└──────┬──────┘
       │
       ▼
┌─────────────┐
│  Express    │  ← Creates jobs in queue
│  API        │
└──────┬──────┘
       │
       ▼
┌─────────────┐
│  BullMQ     │  ← Job queue
│  + Redis    │
└──────┬──────┘
       │
       ├─────────────────┬─────────────────┐
       ▼                 ▼                 ▼
┌─────────────┐  ┌─────────────┐  ┌─────────────┐
│  Transcode  │  │  Thumbnail  │  │  ML Analysis│
│  Worker     │  │  Worker     │  │  Worker     │
└─────────────┘  └─────────────┘  └──────┬──────┘
       │                 │                │
       └─────────────────┴────────────────┘
                         │
                         ▼
              ┌─────────────────────┐
              │  Cloudinary / S3    │  ← Video storage + CDN
              │  PostgreSQL         │  ← Metadata + Analytics
              └─────────────────────┘
```

## Key Features Implemented

✅ **Video Upload**
- Chunked upload with progress tracking
- File validation (type, size)
- Cloudinary integration

✅ **Video Processing**
- FFmpeg transcoding to multiple resolutions
- HLS-ready MP4 output
- Automatic thumbnail generation

✅ **ML Analytics**
- YOLOv8 object detection
- Scene change detection
- Dominant color extraction
- NSFW content moderation

✅ **Distributed Architecture**
- BullMQ job queue
- Horizontal worker scaling
- Automatic retry with exponential backoff
- Redis-based coordination

✅ **Frontend**
- Next.js 14 with App Router
- Responsive UI with Tailwind CSS
- Real-time upload progress
- Video player with multiple resolutions

## Next Steps

1. **Add More Workers**: Scale horizontally by running multiple worker instances
2. **Enable GPU**: Configure PyTorch with CUDA for 10x faster ML processing
3. **Deploy**: Follow deployment guide for production deployment
4. **Customize**: Modify resolutions, ML models, or add new features

## Common Commands

```bash
# Start all services
npm run dev

# Build all services
npm run build

# Docker commands
npm run docker:up       # Start with Docker
npm run docker:down     # Stop Docker
npm run docker:logs     # View logs
npm run docker:build    # Rebuild images

# Database commands
cd backend
npx prisma studio       # Open database GUI
npx prisma migrate dev  # Run migrations
```

## Support

- **Backend API**: http://localhost:3000
- **Frontend**: http://localhost:5173
- **ML Service**: http://localhost:8000
- **Redis**: localhost:6379
- **PostgreSQL**: Check your .env for connection string

## Resource Requirements

### Minimum:
- CPU: 2 cores
- RAM: 4GB
- Storage: 10GB

### Recommended:
- CPU: 4+ cores
- RAM: 8GB+
- Storage: 50GB+ (for video storage)

## Production Deployment

See `docs/DEPLOYMENT_GUIDE.md` for instructions on deploying to:
- **Frontend**: Vercel (free)
- **Backend + Workers**: Railway ($5/month)
- **ML Service**: Render or Railway
- **Database**: Supabase (free)
- **Redis**: Upstash (free)
- **Storage**: Cloudinary (25GB free)

**Total Cost**: $0-10/month

---

**Made with ❤️ for your portfolio**

This project demonstrates production-grade distributed systems architecture and is perfect for FAANG interviews!
