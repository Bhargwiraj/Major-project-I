import asyncio
from fastapi import APIRouter, HTTPException, Response

from app.config import get_settings
from app.models.schemas import TTSRequest
from app.services.tts_service import is_backend_tts_configured, synthesize_tts_mp3

router = APIRouter(prefix="/api/tts", tags=["Text-to-Speech"])


@router.get("/status")
def tts_status():
    settings = get_settings()
    return {
        "provider": settings.TTS_PROVIDER,
        "configured": is_backend_tts_configured(),
        "supported_languages": ["en", "hi", "es"],
    }


@router.post("")
async def synthesize_speech(payload: TTSRequest):
    if not is_backend_tts_configured():
        raise HTTPException(
            status_code=503,
            detail="Backend TTS fallback is not configured. Set TTS_PROVIDER=gtts in backend/.env.",
        )
    try:
        audio_bytes = await asyncio.to_thread(
            synthesize_tts_mp3,
            payload.text,
            payload.language,
            payload.slow,
        )
        return Response(content=audio_bytes, media_type="audio/mpeg")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Backend TTS synthesis failed: {exc}",
        ) from exc
