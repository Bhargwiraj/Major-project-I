"""MediaPipe HandLandmarker + OpenCV frame recognition service (supports 1 & 2 hands)."""

import base64
import io
import threading
import time
from typing import Optional

import numpy as np

try:
    import cv2  # type: ignore
except Exception:
    cv2 = None  # Fallback to Pillow if headless container lacks libGL.so.1

from PIL import Image

from app.config import get_settings
from app.models.schemas import GestureRecognitionResponse, LanguageCode, LandmarkPoint
from app.services.gesture_classifier import classify_multi_hand_landmarks
from app.utils.mediapipe_bootstrap import import_mediapipe


class MediaPipeHandService:
    """Thread-safe wrapper around MediaPipe HandLandmarker and OpenCV decoding."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._detector = None
        self._mp = None
        self._init_error: Optional[str] = None
        self._initialized = False

    def ensure_initialized(self) -> None:
        if self._initialized:
            return
        with self._lock:
            if self._initialized:
                return
            settings = get_settings()
            model_path = settings.MEDIAPIPE_MODEL_PATH
            if not model_path.exists():
                self._init_error = (
                    f"MediaPipe model file not found at {model_path}. "
                    "Please check MEDIAPIPE_MODEL_PATH in .env."
                )
                self._initialized = True
                return
            try:
                mp = import_mediapipe()
                from mediapipe.tasks import python as mp_python
                from mediapipe.tasks.python import vision

                base_options = mp_python.BaseOptions(model_asset_path=str(model_path))
                options = vision.HandLandmarkerOptions(
                    base_options=base_options,
                    running_mode=vision.RunningMode.IMAGE,
                    num_hands=2,
                    min_hand_detection_confidence=settings.MIN_HAND_DETECTION_CONFIDENCE,
                    min_hand_presence_confidence=settings.MIN_HAND_PRESENCE_CONFIDENCE,
                    min_tracking_confidence=settings.MIN_TRACKING_CONFIDENCE,
                )
                self._detector = vision.HandLandmarker.create_from_options(options)
                self._mp = mp
                self._init_error = None
            except Exception as exc:
                self._init_error = f"Failed to initialize MediaPipe HandLandmarker: {exc}"
            finally:
                self._initialized = True

    @property
    def is_ready(self) -> bool:
        self.ensure_initialized()
        return self._detector is not None and self._init_error is None

    @property
    def status_detail(self) -> str:
        self.ensure_initialized()
        return self._init_error or "MediaPipe HandLandmarker ready (1 & 2 hands)"

    def recognize_image_bytes(
        self,
        image_bytes: bytes,
        language: LanguageCode = "en",
    ) -> GestureRecognitionResponse:
        start = time.perf_counter()
        self.ensure_initialized()

        if self._detector is None or self._mp is None:
            elapsed = round((time.perf_counter() - start) * 1000, 2)
            return GestureRecognitionResponse(
                hand_detected=False,
                hands_count=0,
                processing_ms=elapsed,
                status_message=self._init_error or "Hand detector unavailable.",
            )

        rgb_frame: Optional[np.ndarray] = None
        if cv2 is not None:
            np_buf = np.frombuffer(image_bytes, dtype=np.uint8)
            bgr_frame = cv2.imdecode(np_buf, cv2.IMREAD_COLOR)
            if bgr_frame is not None and bgr_frame.size > 0:
                rgb_frame = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
        else:
            try:
                pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
                rgb_frame = np.asarray(pil_img, dtype=np.uint8)
            except Exception:
                rgb_frame = None

        if rgb_frame is None or rgb_frame.size == 0:
            elapsed = round((time.perf_counter() - start) * 1000, 2)
            return GestureRecognitionResponse(
                hand_detected=False,
                hands_count=0,
                processing_ms=elapsed,
                status_message="Could not decode video frame.",
            )

        mp_image = self._mp.Image(image_format=self._mp.ImageFormat.SRGB, data=rgb_frame)

        with self._lock:
            result = self._detector.detect(mp_image)

        elapsed = round((time.perf_counter() - start) * 1000, 2)

        if not result.hand_landmarks:
            return GestureRecognitionResponse(
                hand_detected=False,
                hands_count=0,
                landmarks=[],
                hands_landmarks=[],
                processing_ms=elapsed,
                status_message="No hand detected. Position your hand clearly inside the frame.",
            )

        hands_landmarks: list[list[LandmarkPoint]] = []
        for raw_hand in result.hand_landmarks[:2]:
            hands_landmarks.append(
                [
                    LandmarkPoint(
                        x=round(float(pt.x), 5),
                        y=round(float(pt.y), 5),
                        z=round(float(pt.z), 5),
                    )
                    for pt in raw_hand
                ]
            )

        handedness_labels: list[str] = []
        presence_scores: list[float] = []
        if result.handedness:
            for hand_cats in result.handedness[:2]:
                if hand_cats:
                    cat = hand_cats[0]
                    label = getattr(cat, "category_name", None) or getattr(cat, "display_name", None)
                    if label:
                        handedness_labels.append(str(label))
                    score = getattr(cat, "score", None)
                    presence_scores.append(float(score) if isinstance(score, (int, float)) and score > 0 else 0.85)
                else:
                    presence_scores.append(0.85)

        classified = classify_multi_hand_landmarks(
            hands_landmarks=hands_landmarks,
            presence_scores=presence_scores or [0.85] * len(hands_landmarks),
            language=language,
        )

        return GestureRecognitionResponse(
            hand_detected=True,
            hands_count=len(hands_landmarks),
            gesture_key=classified.gesture_key,
            gesture_name=classified.gesture_name,
            category=classified.category,
            hands_required=classified.hands_required,
            sentence=classified.sentence,
            translations=classified.translations,
            confidence=classified.confidence,
            handedness=" + ".join(handedness_labels) if handedness_labels else None,
            landmarks=hands_landmarks[0],
            hands_landmarks=hands_landmarks,
            finger_states=classified.finger_states,
            processing_ms=elapsed,
            status_message=classified.status_message,
        )

    def recognize_base64_frame(
        self,
        image_base64: str,
        language: LanguageCode = "en",
    ) -> GestureRecognitionResponse:
        encoded = image_base64.strip()
        if "," in encoded and encoded.startswith("data:"):
            encoded = encoded.split(",", 1)[1]
        try:
            raw_bytes = base64.b64decode(encoded, validate=False)
        except Exception:
            return GestureRecognitionResponse(
                hand_detected=False,
                hands_count=0,
                processing_ms=0.0,
                status_message="Invalid base64 image payload.",
            )
        return self.recognize_image_bytes(raw_bytes, language=language)


hand_detector_service = MediaPipeHandService()
