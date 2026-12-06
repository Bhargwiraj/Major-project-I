"""Server-side Text-to-Speech fallback service using configured TTS_PROVIDER."""

import io
from app.config import get_settings
from app.models.schemas import LanguageCode


def is_backend_tts_configured() -> bool:
    settings = get_settings()
    return settings.TTS_PROVIDER == "gtts"


def synthesize_tts_mp3(text: str, language: LanguageCode = "en", slow: bool = False) -> bytes:
    """Synthesize spoken MP3 audio using configured gTTS provider."""
    settings = get_settings()
    if settings.TTS_PROVIDER != "gtts":
        raise RuntimeError(
            "Backend TTS is disabled (TTS_PROVIDER=none). Set TTS_PROVIDER=gtts in backend/.env."
        )

    cleaned = text.strip()
    if not cleaned:
        raise ValueError("Text to synthesize cannot be empty.")

    from gtts import gTTS

    buf = io.BytesIO()
    tts = gTTS(text=cleaned, lang=language, slow=slow)
    tts.write_to_fp(buf)
    return buf.getvalue()
