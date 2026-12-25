import asyncio
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.config import get_settings

from app.models.schemas import (
    ClassifyLandmarksRequest,
    GestureRecognitionResponse,
    LanguageCode,
    RecognizeFrameRequest,
)
from app.services.gesture_classifier import classify_multi_hand_landmarks
from app.services.mediapipe_detector import hand_detector_service
from app.services.translation_service import (
    CATEGORIES,
    GESTURE_PHRASES,
    PHRASE_LIBRARY,
)

router = APIRouter(prefix="/api/gesture", tags=["Gesture Recognition"])


@router.get("/supported")
def list_supported_gestures():
    return {
        "categories": CATEGORIES,
        "gestures": [
            {
                "key": key,
                "name": meta["name"],
                "category": meta["category"],
                "hands_required": meta["hands_required"],
                "pose_cue": meta["pose_cue"],
                "emoji": meta.get("emoji", "✋"),
                "translations": {
                    "en": meta["en"],
                    "hi": meta["hi"],
                    "es": meta["es"],
                },
            }
            for key, meta in GESTURE_PHRASES.items()
        ],
    }


@router.get("/model")
def download_hand_landmarker_model():
    """Serve the official MediaPipe HandLandmarker task bundle for browser WASM fallback."""
    model_path = get_settings().MEDIAPIPE_MODEL_PATH
    if not model_path.exists():
        raise HTTPException(status_code=404, detail="HandLandmarker model file not found.")
    return FileResponse(
        path=str(model_path),
        media_type="application/octet-stream",
        filename="hand_landmarker.task",
        headers={"Cache-Control": "public, max-age=86400"},
    )


@router.get("/library")
def get_gesture_and_phrase_library():
    return {
        "categories": CATEGORIES,
        "gestures": GESTURE_PHRASES,
        "phrases": PHRASE_LIBRARY,
    }


@router.post("/recognize", response_model=GestureRecognitionResponse)
async def recognize_frame(payload: RecognizeFrameRequest):
    return await asyncio.to_thread(
        hand_detector_service.recognize_base64_frame,
        payload.image_base64,
        payload.language,
    )


@router.post("/recognize-upload", response_model=GestureRecognitionResponse)
async def recognize_uploaded_image(
    file: UploadFile = File(...),
    language: LanguageCode = Form("en"),
):
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    return await asyncio.to_thread(
        hand_detector_service.recognize_image_bytes,
        raw_bytes,
        language,
    )


@router.post("/classify-landmarks", response_model=GestureRecognitionResponse)
def classify_landmarks(payload: ClassifyLandmarksRequest):
    hands = [payload.landmarks]
    scores = [payload.presence_score]
    if payload.second_hand_landmarks is not None:
        hands.append(payload.second_hand_landmarks)
        scores.append(payload.second_presence_score)

    result = classify_multi_hand_landmarks(
        hands_landmarks=hands,
        presence_scores=scores,
        language=payload.language,
    )
    return GestureRecognitionResponse(
        hand_detected=True,
        hands_count=len(hands),
        gesture_key=result.gesture_key,
        gesture_name=result.gesture_name,
        category=result.category,
        hands_required=result.hands_required,
        sentence=result.sentence,
        translations=result.translations,
        confidence=result.confidence,
        handedness=payload.handedness,
        landmarks=payload.landmarks,
        hands_landmarks=hands,
        finger_states=result.finger_states,
        processing_ms=0.0,
        status_message=result.status_message,
    )
