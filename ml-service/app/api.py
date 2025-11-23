from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, HttpUrl
from typing import List, Dict, Any
import time

from app.services.object_detection import ObjectDetectionService
from app.services.scene_analysis import SceneAnalysisService
from app.services.nsfw_detection import NSFWDetectionService
from app.config import get_settings

app = FastAPI(
    title="Video Processing ML Service",
    description="Machine Learning service for video analysis",
    version="1.0.0"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

settings = get_settings()

# Initialize services
object_detection_service = ObjectDetectionService()
scene_analysis_service = SceneAnalysisService()
nsfw_detection_service = NSFWDetectionService()

# Request/Response Models
class VideoAnalysisRequest(BaseModel):
    video_url: str

class ObjectDetectionResponse(BaseModel):
    objects: List[Dict[str, Any]]
    object_counts: Dict[str, int]
    frames_analyzed: int
    processing_time: float

class SceneAnalysisResponse(BaseModel):
    scenes: List[Dict[str, Any]]
    dominant_colors: List[List[int]]
    processing_time: float

class NSFWDetectionResponse(BaseModel):
    nsfw_score: float
    is_nsfw: bool
    processing_time: float

# Health check
@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "timestamp": time.time(),
        "models_loaded": {
            "object_detection": object_detection_service.is_loaded(),
            "scene_analysis": True,
            "nsfw_detection": True
        }
    }

# Object Detection
@app.post("/api/detect", response_model=ObjectDetectionResponse)
async def detect_objects(request: VideoAnalysisRequest):
    """
    Detect objects in video using YOLO
    """
    try:
        start_time = time.time()

        result = await object_detection_service.detect_objects(request.video_url)

        processing_time = (time.time() - start_time) * 1000  # milliseconds

        return ObjectDetectionResponse(
            objects=result["objects"],
            object_counts=result["object_counts"],
            frames_analyzed=result["frames_analyzed"],
            processing_time=processing_time
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# Scene Analysis
@app.post("/api/analyze-scenes", response_model=SceneAnalysisResponse)
async def analyze_scenes(request: VideoAnalysisRequest):
    """
    Analyze scenes and extract dominant colors
    """
    try:
        start_time = time.time()

        result = await scene_analysis_service.analyze_scenes(request.video_url)

        processing_time = (time.time() - start_time) * 1000  # milliseconds

        return SceneAnalysisResponse(
            scenes=result["scenes"],
            dominant_colors=result["dominant_colors"],
            processing_time=processing_time
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# NSFW Detection
@app.post("/api/nsfw-check", response_model=NSFWDetectionResponse)
async def check_nsfw(request: VideoAnalysisRequest):
    """
    Check video for NSFW content
    """
    try:
        start_time = time.time()

        result = await nsfw_detection_service.check_nsfw(request.video_url)

        processing_time = (time.time() - start_time) * 1000  # milliseconds

        return NSFWDetectionResponse(
            nsfw_score=result["nsfw_score"],
            is_nsfw=result["is_nsfw"],
            processing_time=processing_time
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=settings.HOST, port=settings.PORT)
