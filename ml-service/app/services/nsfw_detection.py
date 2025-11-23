import cv2
import numpy as np
from typing import Dict, Any
import tempfile
import aiohttp
import aiofiles
import os

from app.config import get_settings

class NSFWDetectionService:
    def __init__(self):
        self.settings = get_settings()

    async def check_nsfw(self, video_url: str) -> Dict[str, Any]:
        """
        Check video for NSFW content

        Note: This is a placeholder implementation.
        In production, you would use a trained NSFW detection model.
        """
        # Download video to temp file
        temp_video_path = await self._download_video(video_url)

        try:
            # Open video
            cap = cv2.VideoCapture(temp_video_path)
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

            frames_analyzed = 0
            nsfw_scores = []
            sample_rate = self.settings.FRAME_SAMPLE_RATE * 2  # Sample less frequently

            frame_count = 0
            max_frames = min(total_frames, 50 * sample_rate)  # Analyze max 50 frames

            while cap.isOpened() and frame_count < max_frames:
                ret, frame = cap.read()
                if not ret:
                    break

                # Sample frames
                if frame_count % sample_rate == 0:
                    # Placeholder: Simple heuristic-based detection
                    # In production, use a trained model like NSFW_model or Inception-v3 fine-tuned
                    score = self._simple_nsfw_heuristic(frame)
                    nsfw_scores.append(score)
                    frames_analyzed += 1

                frame_count += 1

            cap.release()

            # Calculate average NSFW score
            avg_nsfw_score = np.mean(nsfw_scores) if nsfw_scores else 0.0
            is_nsfw = avg_nsfw_score > self.settings.NSFW_THRESHOLD

            return {
                "nsfw_score": round(float(avg_nsfw_score), 3),
                "is_nsfw": is_nsfw
            }

        finally:
            # Clean up temp file
            if os.path.exists(temp_video_path):
                os.unlink(temp_video_path)

    def _simple_nsfw_heuristic(self, frame: np.ndarray) -> float:
        """
        Simple heuristic for NSFW detection (placeholder)

        In production, replace with:
        - Pre-trained NSFW detection model
        - Skin tone detection
        - Object detection for explicit content
        """
        # Convert to HSV for skin tone detection
        hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)

        # Define skin color range in HSV
        lower_skin = np.array([0, 20, 70], dtype=np.uint8)
        upper_skin = np.array([20, 255, 255], dtype=np.uint8)

        # Create mask for skin tones
        skin_mask = cv2.inRange(hsv, lower_skin, upper_skin)

        # Calculate percentage of skin pixels
        skin_percentage = np.count_nonzero(skin_mask) / (frame.shape[0] * frame.shape[1])

        # Simple heuristic: High skin percentage might indicate NSFW
        # This is NOT reliable and should be replaced with a proper model
        score = min(skin_percentage * 2, 1.0)  # Normalize to 0-1

        return score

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
