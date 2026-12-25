from functools import lru_cache
from pathlib import Path
import os
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


class Settings:
    """Application configuration loaded from environment variables with safe defaults."""

    def __init__(self) -> None:
        self.APP_NAME: str = os.getenv("APP_NAME", "SignBridge AI Backend")
        self.APP_ENV: str = os.getenv("APP_ENV", "development")
        self.HOST: str = os.getenv("HOST", "0.0.0.0")
        self.PORT: int = int(os.getenv("PORT", "8000"))

        raw_origins = os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:4173,http://127.0.0.1:4173",
        )
        self.CORS_ORIGINS: list[str] = [
            origin.strip() for origin in raw_origins.split(",") if origin.strip()
        ]

        model_rel = os.getenv("MEDIAPIPE_MODEL_PATH", "models/hand_landmarker.task")
        model_path = Path(model_rel)
        if not model_path.is_absolute():
            model_path = BACKEND_DIR / model_path
        self.MEDIAPIPE_MODEL_PATH: Path = model_path

        self.MIN_HAND_DETECTION_CONFIDENCE: float = float(
            os.getenv("MIN_HAND_DETECTION_CONFIDENCE", "0.55")
        )
        self.MIN_HAND_PRESENCE_CONFIDENCE: float = float(
            os.getenv("MIN_HAND_PRESENCE_CONFIDENCE", "0.55")
        )
        self.MIN_TRACKING_CONFIDENCE: float = float(
            os.getenv("MIN_TRACKING_CONFIDENCE", "0.55")
        )

        # Translation API settings (kept strictly server-side, never exposed to frontend)
        # Supported providers: "auto" (google_free -> mymemory), "mymemory", "google_free", "libretranslate", "google_cloud", "none"
        self.TRANSLATION_PROVIDER: str = os.getenv("TRANSLATION_PROVIDER", "auto").strip().lower()
        self.TRANSLATION_API_URL: str = os.getenv("TRANSLATION_API_URL", "").strip()
        self.TRANSLATION_API_KEY: str = os.getenv("TRANSLATION_API_KEY", "").strip()
        self.TRANSLATION_API_EMAIL: str = os.getenv("TRANSLATION_API_EMAIL", "").strip()
        self.TRANSLATION_TIMEOUT_SECONDS: float = float(
            os.getenv("TRANSLATION_TIMEOUT_SECONDS", "6.0")
        )

        # Optional Backend TTS fallback when browser lacks voices for a language (e.g. hi-IN, es-ES)
        # Supported providers: "gtts", "none"
        self.TTS_PROVIDER: str = os.getenv("TTS_PROVIDER", "gtts").strip().lower()
        self.TTS_TIMEOUT_SECONDS: float = float(os.getenv("TTS_TIMEOUT_SECONDS", "8.0"))


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
