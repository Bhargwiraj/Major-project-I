from fastapi import APIRouter

from app.config import get_settings
from app.services.mediapipe_detector import hand_detector_service
from app.services.room_manager import room_manager
from app.services.translation_service import CATEGORIES, GESTURE_PHRASES, PHRASE_LIBRARY
from app.services.tts_service import is_backend_tts_configured

router = APIRouter(prefix="/api", tags=["Health"])


@router.get("/health")
def health_check():
    settings = get_settings()
    return {
        "status": "ok",
        "app_name": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "mediapipe_ready": hand_detector_service.is_ready,
        "mediapipe_detail": hand_detector_service.status_detail,
        "translation_provider": settings.TRANSLATION_PROVIDER,
        "tts_provider": settings.TTS_PROVIDER,
        "backend_tts_ready": is_backend_tts_configured(),
        "active_rooms": room_manager.active_room_count(),
        "total_rooms": room_manager.total_room_count(),
        "supported_languages": ["en", "hi", "es"],
        "categories": CATEGORIES,
        "supported_gestures_count": len(GESTURE_PHRASES),
        "phrase_library_count": len(PHRASE_LIBRARY),
        "supported_gestures": [
            {
                "key": key,
                "name": meta["name"],
                "category": meta["category"],
                "hands_required": meta["hands_required"],
                "en": meta["en"],
                "hi": meta["hi"],
                "es": meta["es"],
            }
            for key, meta in GESTURE_PHRASES.items()
        ],
    }
