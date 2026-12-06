from fastapi import APIRouter

from app.models.schemas import TranslateRequest, TranslateResponse
from app.services.translation_service import (
    CATEGORIES,
    COMMON_PHRASES,
    GESTURE_PHRASES,
    PHRASE_LIBRARY,
    translate_text,
)

router = APIRouter(prefix="/api/translate", tags=["Translation"])


@router.get("/phrasebook")
def get_phrasebook():
    return {
        "categories": CATEGORIES,
        "gesture_phrases": [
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
        "phrases": PHRASE_LIBRARY,
        "common_phrases": COMMON_PHRASES,
    }


@router.post("", response_model=TranslateResponse)
async def translate_endpoint(payload: TranslateRequest):
    return await translate_text(
        text=payload.text,
        target_language=payload.target_language,
        source_language=payload.source_language,
    )
