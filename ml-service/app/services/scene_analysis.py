import cv2
import numpy as np
from sklearn.cluster import KMeans
from typing import List, Dict, Any
import tempfile
import aiohttp
import aiofiles
import os

from app.config import get_settings

class SceneAnalysisService:
    def __init__(self):
        self.settings = get_settings()

    async def analyze_scenes(self, video_url: str) -> Dict[str, Any]:
        """
        Analyze scenes and detect scene changes
        """
        # Download video to temp file
        temp_video_path = await self._download_video(video_url)

        try:
            # Open video
            cap = cv2.VideoCapture(temp_video_path)
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            fps = cap.get(cv2.CAP_PROP_FPS)

            scenes = []
            dominant_colors = []

            prev_frame = None
            scene_start = 0
            frame_count = 0
            sample_rate = self.settings.FRAME_SAMPLE_RATE

            # For dominant color extraction
            sampled_frames = []

            while cap.isOpened():
                ret, frame = cap.read()
                if not ret:
                    break

                # Sample frames
                if frame_count % sample_rate == 0:
                    # Convert to grayscale for scene detection
                    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

                    if prev_frame is not None:
                        # Calculate frame difference
                        diff = cv2.absdiff(gray, prev_frame)
                        diff_score = np.mean(diff)

                        # Detect scene change (threshold-based)
                        if diff_score > 30:  # Threshold for scene change
                            timestamp = frame_count / fps if fps > 0 else 0
                            duration = (frame_count - scene_start) / fps if fps > 0 else 0

                            scenes.append({
                                "start_time": round(scene_start / fps if fps > 0 else 0, 2),
                                "end_time": round(timestamp, 2),
                                "duration": round(duration, 2),
                                "change_score": round(diff_score, 2)
                            })

                            scene_start = frame_count

                    prev_frame = gray

                    # Sample frames for color analysis (max 10 frames)
                    if len(sampled_frames) < 10:
                        sampled_frames.append(frame)

                frame_count += 1

            # Add final scene
            if fps > 0:
                scenes.append({
                    "start_time": round(scene_start / fps, 2),
                    "end_time": round(frame_count / fps, 2),
                    "duration": round((frame_count - scene_start) / fps, 2),
                    "change_score": 0.0
                })

            cap.release()

            # Extract dominant colors from sampled frames
            if sampled_frames:
                dominant_colors = self._extract_dominant_colors(sampled_frames)

            return {
                "scenes": scenes,
                "dominant_colors": dominant_colors
            }

        finally:
            # Clean up temp file
            if os.path.exists(temp_video_path):
                os.unlink(temp_video_path)

    def _extract_dominant_colors(self, frames: List[np.ndarray], n_colors: int = 5) -> List[List[int]]:
        """Extract dominant colors using KMeans clustering"""
        # Combine all frames
        all_pixels = []
        for frame in frames:
            # Resize to reduce computation
            small_frame = cv2.resize(frame, (100, 100))
            pixels = small_frame.reshape(-1, 3)
            all_pixels.append(pixels)

        all_pixels = np.vstack(all_pixels)

        # Sample pixels if too many
        if len(all_pixels) > 10000:
            indices = np.random.choice(len(all_pixels), 10000, replace=False)
            all_pixels = all_pixels[indices]

        # KMeans clustering
        kmeans = KMeans(n_clusters=n_colors, random_state=42, n_init=10)
        kmeans.fit(all_pixels)

        # Get cluster centers (dominant colors)
        colors = kmeans.cluster_centers_.astype(int)

        # Convert BGR to RGB
        colors_rgb = [[int(c[2]), int(c[1]), int(c[0])] for c in colors]

        return colors_rgb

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
