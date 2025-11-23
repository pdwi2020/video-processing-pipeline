# ML Service - Video Processing Pipeline

Python FastAPI service for machine learning analysis of videos using YOLOv8 and computer vision.

## Features

- **Object Detection**: YOLOv8 for detecting objects in video frames
- **Scene Analysis**: Detect scene changes and extract dominant colors
- **NSFW Detection**: Content moderation (placeholder implementation)
- **RESTful API**: FastAPI with async support
- **Scalable**: Frame sampling and batch processing

## Tech Stack

- Python 3.11+
- FastAPI
- YOLOv8 (Ultralytics)
- OpenCV
- PyTorch
- NumPy
- scikit-learn

## Setup

### 1. Create virtual environment

```bash
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure environment

```bash
cp .env.example .env
```

Edit `.env` if needed (defaults are fine for most cases).

### 4. Download YOLO model

On first run, YOLOv8 will automatically download the model weights (~6MB for yolov8n.pt).

### 5. Start service

```bash
python main.py
```

The service will be available at `http://localhost:8000`

## API Endpoints

### Health Check

#### GET /health

Check service health and model status.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": 1704067200.0,
  "models_loaded": {
    "object_detection": true,
    "scene_analysis": true,
    "nsfw_detection": true
  }
}
```

### Object Detection

#### POST /api/detect

Detect objects in video using YOLOv8.

**Request:**
```json
{
  "video_url": "https://example.com/video.mp4"
}
```

**Response:**
```json
{
  "objects": [
    {
      "timestamp": 0.5,
      "label": "person",
      "confidence": 0.92,
      "bbox": [100.5, 200.3, 450.2, 600.8]
    },
    {
      "timestamp": 1.0,
      "label": "car",
      "confidence": 0.87,
      "bbox": [300.1, 400.5, 700.9, 500.2]
    }
  ],
  "object_counts": {
    "person": 15,
    "car": 5,
    "dog": 2
  },
  "frames_analyzed": 50,
  "processing_time": 1234.56
}
```

### Scene Analysis

#### POST /api/analyze-scenes

Analyze scenes and extract dominant colors.

**Request:**
```json
{
  "video_url": "https://example.com/video.mp4"
}
```

**Response:**
```json
{
  "scenes": [
    {
      "start_time": 0.0,
      "end_time": 5.5,
      "duration": 5.5,
      "change_score": 45.2
    },
    {
      "start_time": 5.5,
      "end_time": 12.3,
      "duration": 6.8,
      "change_score": 52.7
    }
  ],
  "dominant_colors": [
    [45, 120, 200],
    [180, 80, 60],
    [220, 220, 220]
  ],
  "processing_time": 876.54
}
```

### NSFW Detection

#### POST /api/nsfw-check

Check video for NSFW content.

**Request:**
```json
{
  "video_url": "https://example.com/video.mp4"
}
```

**Response:**
```json
{
  "nsfw_score": 0.15,
  "is_nsfw": false,
  "processing_time": 543.21
}
```

## Configuration

Environment variables (`.env`):

```env
# Server
HOST=0.0.0.0
PORT=8000
WORKERS=1

# Model
YOLO_MODEL=yolov8n.pt          # Nano model (6MB, fastest)
                                # Options: yolov8n, yolov8s, yolov8m, yolov8l, yolov8x
CONFIDENCE_THRESHOLD=0.5        # Detection confidence threshold
IOU_THRESHOLD=0.45              # Intersection over Union threshold

# Frame Sampling
FRAME_SAMPLE_RATE=30            # Sample every Nth frame
MAX_FRAMES=100                  # Maximum frames to process

# NSFW Detection
NSFW_THRESHOLD=0.6              # Threshold for flagging as NSFW
```

## YOLO Model Options

| Model     | Size  | Speed     | Accuracy |
|-----------|-------|-----------|----------|
| yolov8n   | 6MB   | Fastest   | Good     |
| yolov8s   | 22MB  | Fast      | Better   |
| yolov8m   | 52MB  | Medium    | Great    |
| yolov8l   | 88MB  | Slow      | Excellent|
| yolov8x   | 136MB | Slowest   | Best     |

**Recommendation**: Use `yolov8n` for production (fast + small). Upgrade to `yolov8s` or `yolov8m` if higher accuracy is needed.

## Performance

- **Object Detection**: ~50-100 frames/video in 1-2 seconds (yolov8n on CPU)
- **Scene Analysis**: ~100 frames/video in <1 second
- **NSFW Detection**: ~25-50 frames/video in <1 second

**GPU Acceleration**: Install PyTorch with CUDA for 10-20x speedup.

## Production Improvements

### NSFW Detection

The current NSFW detection is a placeholder. For production, use:

1. **NudeNet**: Pre-trained NSFW detection model
   ```bash
   pip install nudenet
   ```

2. **Yahoo OpenNSFW**: TensorFlow model
   - Download from: https://github.com/yahoo/open_nsfw

3. **Custom Model**: Fine-tune ResNet or EfficientNet on NSFW dataset

### Object Detection

- Use GPU for faster inference
- Implement batch processing
- Cache results in Redis
- Add custom object classes if needed

### Scalability

- Deploy multiple workers with load balancer
- Use Ray or Celery for distributed processing
- Store processed results in database
- Implement request queuing for high load

## Docker Deployment

```dockerfile
FROM python:3.11-slim

WORKDIR /app

RUN apt-get update && apt-get install -y \
    libgl1-mesa-glx \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["python", "main.py"]
```

## Error Handling

All endpoints return consistent error responses:

```json
{
  "detail": "Error message"
}
```

HTTP Status Codes:
- 200: Success
- 400: Bad Request
- 500: Internal Server Error

## Development

```bash
# Start with hot reload
python main.py

# Run with uvicorn directly
uvicorn app.api:app --reload --host 0.0.0.0 --port 8000

# Test endpoints
curl -X POST http://localhost:8000/api/detect \
  -H "Content-Type: application/json" \
  -d '{"video_url": "https://example.com/video.mp4"}'
```

## License

MIT
