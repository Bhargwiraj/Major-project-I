import asyncio
import sys
from pathlib import Path
import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import get_settings
from app.services.translation_service import (
    CATEGORIES,
    GESTURE_PHRASES,
    PHRASE_LIBRARY,
    detect_source_language,
    translate_text,
)


def test_library_has_all_6_categories_and_15_gestures():
    assert len(CATEGORIES) == 6
    assert len(GESTURE_PHRASES) == 15
    assert len(PHRASE_LIBRARY) >= 60


def test_auto_detect_source_language():
    assert detect_source_language("नमस्ते, आप कैसे हैं?") == "hi"
    assert detect_source_language("मुझे आज बाज़ार जाना है।") == "hi"
    assert detect_source_language("Hola, ¿cómo estás hoy?") == "es"
    assert detect_source_language("Quiero ir a casa por favor.") == "es"
    assert detect_source_language("I am going to the library tomorrow morning.") == "en"


def test_all_6_translation_directions_across_gestures_and_phrases():
    directions = [
        ("en", "hi"),
        ("en", "es"),
        ("hi", "en"),
        ("hi", "es"),
        ("es", "en"),
        ("es", "hi"),
    ]

    for key, meta in GESTURE_PHRASES.items():
        for src, tgt in directions:
            res = asyncio.run(translate_text(meta[src], target_language=tgt, source_language=src))
            assert res.translated is True
            assert res.is_verified_phrase is True
            assert res.translated_text == meta[tgt], f"Mismatch for {key} {src}->{tgt}"

    for phrase in PHRASE_LIBRARY:
        res_hi = asyncio.run(translate_text(phrase["en"], target_language="hi", source_language="en"))
        res_es = asyncio.run(translate_text(phrase["en"], target_language="es", source_language="en"))
        assert res_hi.translated_text == phrase["hi"]
        assert res_es.translated_text == phrase["es"]


def test_offline_none_provider_returns_honest_notice_not_fake_translation(monkeypatch):
    monkeypatch.setenv("TRANSLATION_PROVIDER", "none")
    monkeypatch.setenv("TRANSLATION_API_URL", "")
    get_settings.cache_clear()
    try:
        res = asyncio.run(
            translate_text(
                "Quantum entanglement demonstration",
                target_language="hi",
                source_language="en",
            )
        )
        assert res.is_verified_phrase is False
        assert res.translated is False
        assert res.method == "offline_unconfigured"
        assert res.translated_text == ""
        assert res.note is not None and "TRANSLATION_PROVIDER" in res.note
    finally:
        get_settings.cache_clear()


def test_arbitrary_translation_timeout_and_external_provider_mock(monkeypatch):
    monkeypatch.setenv("TRANSLATION_PROVIDER", "mymemory")
    get_settings.cache_clear()

    class MockSuccessClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, params=None):
            class Resp:
                status_code = 200

                @staticmethod
                def json():
                    return {
                        "responseStatus": 200,
                        "responseData": {"translatedText": "Voy al mercado ahora."},
                    }

            return Resp()

    monkeypatch.setattr(httpx, "AsyncClient", MockSuccessClient)
    try:
        res = asyncio.run(
            translate_text("I am going to the market now.", target_language="es", source_language="auto")
        )
        assert res.translated is True
        assert res.source_language == "en"
        assert res.translated_text == "Voy al mercado ahora."
        assert res.method == "mymemory_api"

        class MockTimeoutClient(MockSuccessClient):
            async def get(self, url, params=None):
                raise httpx.TimeoutException("Timed out")

        monkeypatch.setattr(httpx, "AsyncClient", MockTimeoutClient)
        res_err = asyncio.run(
            translate_text("I am going to the market now.", target_language="hi", source_language="en")
        )
        assert res_err.translated is False
        assert res_err.translated_text == ""
        assert res_err.method == "external_timeout"
        assert "timed out" in (res_err.note or "").lower()
    finally:
        get_settings.cache_clear()


def test_mymemory_429_cascades_to_google_translate_fallback(monkeypatch):
    monkeypatch.setenv("TRANSLATION_PROVIDER", "mymemory")
    get_settings.cache_clear()

    class MockRateLimitWithFallbackClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, params=None):
            if "mymemory.translated.net" in url:
                class RateLimitResp:
                    status_code = 429

                    @staticmethod
                    def json():
                        return {}

                return RateLimitResp()

            class GoogleResp:
                status_code = 200

                @staticmethod
                def json():
                    return [[["नमस्ते मेरा नाम राम है", "hello my name is ram", None, None, 10]]]

            return GoogleResp()

    monkeypatch.setattr(httpx, "AsyncClient", MockRateLimitWithFallbackClient)
    try:
        res = asyncio.run(
            translate_text("hello my name is ram", target_language="hi", source_language="en")
        )
        assert res.translated is True
        assert res.translated_text == "नमस्ते मेरा नाम राम है"
        assert res.method == "google_translate_api"
    finally:
        get_settings.cache_clear()


def test_google_302_cascades_to_clients5_and_rejects_echoed_text(monkeypatch):
    monkeypatch.setenv("TRANSLATION_PROVIDER", "auto")
    get_settings.cache_clear()

    class MockRedirectAndEchoClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url, params=None):
            if "translate.googleapis.com" in url:
                class RedirectResp:
                    status_code = 302

                    @staticmethod
                    def json():
                        return {}

                return RedirectResp()

            if "clients5.google.com" in url:
                if params and "echoed test sentence" in params.get("q", ""):
                    class EchoResp:
                        status_code = 200

                        @staticmethod
                        def json():
                            return ["echoed test sentence"]

                    return EchoResp()

                class Clients5Resp:
                    status_code = 200

                    @staticmethod
                    def json():
                        return ["नमस्ते, मैं इसके बारे में जानना चाहता हूँ"]

                return Clients5Resp()

            # MyMemory also echoes when asked about "echoed test sentence"
            class EchoMmResp:
                status_code = 200

                @staticmethod
                def json():
                    return {
                        "responseStatus": 200,
                        "responseData": {"translatedText": "echoed test sentence"},
                    }

            return EchoMmResp()

    monkeypatch.setattr(httpx, "AsyncClient", MockRedirectAndEchoClient)
    try:
        res = asyncio.run(
            translate_text(
                "Hello this is I want to know about",
                target_language="hi",
                source_language="en",
            )
        )
        assert res.translated is True
        assert res.translated_text == "नमस्ते, मैं इसके बारे में जानना चाहता हूँ"
        assert res.method == "google_clients5_api"

        echoed = asyncio.run(
            translate_text("echoed test sentence", target_language="hi", source_language="en")
        )
        assert echoed.translated is False
        assert echoed.translated_text == ""
    finally:
        get_settings.cache_clear()
