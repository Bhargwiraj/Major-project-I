import sys
from pathlib import Path
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import get_settings
from app.main import app


def test_tts_status_and_disabled_mode(monkeypatch):
    monkeypatch.setenv("TTS_PROVIDER", "none")
    get_settings.cache_clear()
    try:
        with TestClient(app) as client:
            st = client.get("/api/tts/status")
            assert st.status_code == 200
            assert st.json()["configured"] is False

            resp = client.post("/api/tts", json={"text": "Hello", "language": "en"})
            assert resp.status_code == 503
    finally:
        get_settings.cache_clear()


def test_tts_endpoint_returns_audio_when_enabled(monkeypatch):
    monkeypatch.setenv("TTS_PROVIDER", "gtts")
    get_settings.cache_clear()

    import app.routers.tts as tts_router

    monkeypatch.setattr(tts_router, "synthesize_tts_mp3", lambda text, lang, slow=False: b"ID3-FAKE-MP3-BYTES")
    try:
        with TestClient(app) as client:
            st = client.get("/api/tts/status")
            assert st.status_code == 200
            assert st.json()["configured"] is True

            resp = client.post("/api/tts", json={"text": "नमस्ते", "language": "hi"})
            assert resp.status_code == 200
            assert resp.headers["content-type"].startswith("audio/mpeg")
            assert resp.content == b"ID3-FAKE-MP3-BYTES"

            bad = client.post("/api/tts", json={"text": "", "language": "en"})
            assert bad.status_code == 422
    finally:
        get_settings.cache_clear()
