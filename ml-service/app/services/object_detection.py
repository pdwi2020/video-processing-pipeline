import cv2
import numpy as np
from ultralytics import YOLO
from collections import Counter
from typing import List, Dict, Any
import tempfile
import aiohttp
import aiofiles
import os

from app.config import get_settings

class ObjectDetectionService:
    def __init__(self):
        self.settings = get_settings()
        self.model = None
        self._load_model()

    def _load_model(self):
        """Load YOLO model"""
        try:
            print(f"📦 Loading YOLO model: {self.settings.YOLO_MODEL}")
            self.model = YOLO(self.settings.YOLO_MODEL)
            print("✅ YOLO model loaded successfully")
        except Exception as e:
            print(f"❌ Failed to load YOLO model: {e}")
            self.model = None

    def is_loaded(self) -> bool:
        return self.model is not None

    async def detect_objects(self, video_url: str) -> Dict[str, Any]:
        """
        Detect objects in video frames using YOLO
        """
        if not self.model:
            raise Exception("YOLO model not loaded")

        # Download video to temp file
        temp_video_path = await self._download_video(video_url)

        try:
            # Open video
            cap = cv2.VideoCapture(temp_video_path)
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            fps = cap.get(cv2.CAP_PROP_FPS)

            objects_detected = []
            all_labels = []
            frames_analyzed = 0

            frame_count = 0
            sample_rate = self.settings.FRAME_SAMPLE_RATE
            max_frames = min(total_frames, self.settings.MAX_FRAMES * sample_rate)

            while cap.isOpened() and frame_count < max_frames:
                ret, frame = cap.read()
                if not ret:
                    break

                # Sample frames
                if frame_count % sample_rate == 0:
                    # Run YOLO detection
                    results = self.model(
                        frame,
                        conf=self.settings.CONFIDENCE_THRESHOLD,
                        iou=self.settings.IOU_THRESHOLD,
                        verbose=False
                    )

                    timestamp = frame_count / fps if fps > 0 else 0

                    # Extract detections
                    for result in results:
                        for box in result.boxes:
                            label = result.names[int(box.cls)]
                            confidence = float(box.conf)
                            bbox = box.xyxy[0].tolist()

                            objects_detected.append({
                                "timestamp": round(timestamp, 2),
                                "label": label,
                                "confidence": round(confidence, 3),
                                "bbox": [round(coord, 2) for coord in bbox]
                            })

                            all_labels.append(label)

                    frames_analyzed += 1

                frame_count += 1

            cap.release()

            # Count objects
            object_counts = dict(Counter(all_labels))

            return {
                "objects": objects_detected,
                "object_counts": object_counts,
                "frames_analyzed": frames_analyzed
            }

        finally:
            # Clean up temp file
            if os.path.exists(temp_video_path):
                os.unlink(temp_video_path)

    async def _download_video(self, video_url: str) -> str:
        """Download video to temporary file"""
        temp_file = tempfile.NamedTemporaryFile(delete=False, suffix='.mp4')

        async with aiohttp.ClientSession() as session:
            async with session.get(video_url) as response:
                if response.status != 200:
                    raise Exception(f"Failed to download video: {response.status}")

                async with aiofiles.open(temp_file.name, 'wb') as f:
                    async for chunk in response.content.iter_chunked(8192):
                        await f.write(chunk)

        return temp_file.name
