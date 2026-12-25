"""Multi-language translation service (English, Hindi, Spanish).

Combines:
1. Verified offline 65-phrase dictionary from `app/data/gesture_library.json`
   across all 6 combinations (en<->hi, en<->es, hi<->es).
2. Reliable script/lexicon source language detection for `source_language="auto"`.
3. Server-side external translation providers configured via `.env`:
   - `mymemory` (free REST endpoint, supports arbitrary sentences in EN/HI/ES)
   - `libretranslate` (`TRANSLATION_API_URL` + optional `TRANSLATION_API_KEY`)
   - `google_cloud` (`TRANSLATION_API_KEY`)
   - `none` (offline verified phrasebook demo mode)
Never fabricates fake translations or exposes API keys to the frontend.
"""

import html
import json
from pathlib import Path
import re
from typing import Optional
import httpx

from app.config import get_settings
from app.models.schemas import LanguageCode, SourceLanguageInput, TranslateResponse

LIBRARY_PATH = Path(__file__).resolve().parent.parent / "data" / "gesture_library.json"


def _load_library() -> dict:
    with LIBRARY_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


_LIBRARY_DATA = _load_library()
CATEGORIES: list[str] = _LIBRARY_DATA["categories"]
GESTURE_PHRASES: dict[str, dict] = _LIBRARY_DATA["gestures"]
PHRASE_LIBRARY: list[dict] = _LIBRARY_DATA["phrases"]

COMMON_PHRASES: list[dict[str, str]] = [
    {"en": p["en"], "hi": p["hi"], "es": p["es"]}
    for p in PHRASE_LIBRARY
    if not p.get("gesture_key")
]

_SPANISH_MARKERS = re.compile(r"[¿¡ñáéíóúü]", re.IGNORECASE)
_SPANISH_WORDS = {
    "hola", "gracias", "quiero", "necesito", "estoy", "como", "cómo",
    "estas", "estás", "donde", "dónde", "buenos", "buenas", "dias", "días",
    "tardes", "noches", "tengo", "ayuda", "agua", "comida", "casa",
    "por", "favor", "puedo", "puedes", "llamo", "llamas", "bien", "mal",
    "pero", "para", "con", "una", "uno", "los", "las", "del", "mi", "tu",
    "te", "me", "adios", "adiós", "hasta", "luego", "señor", "señora",
}


def _normalize_phrase(text: str) -> str:
    cleaned = text.strip().lower()
    cleaned = re.sub(r"[.!?,¡¿।]+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned


_DIRECTIONAL_INDEX: dict[tuple[str, str], dict[str, str]] = {}
_ANY_LANG_INDEX: dict[str, tuple[str, dict[str, str]]] = {}

_ORDERED_ENTRIES: list[dict[str, str]] = [
    {"en": v["en"], "hi": v["hi"], "es": v["es"]}
    for v in GESTURE_PHRASES.values()
] + [
    {"en": p["en"], "hi": p["hi"], "es": p["es"]}
    for p in PHRASE_LIBRARY
]

for _entry in _ORDERED_ENTRIES:
    for _lang in ("en", "hi", "es"):
        _norm = _normalize_phrase(_entry[_lang])
        if (_lang, _norm) not in _DIRECTIONAL_INDEX:
            _DIRECTIONAL_INDEX[(_lang, _norm)] = _entry
        if _norm not in _ANY_LANG_INDEX:
            _ANY_LANG_INDEX[_norm] = (_lang, _entry)

_ALIASES = {
    ("en", "hello"): GESTURE_PHRASES["OPEN_PALM"],
    ("en", "i am fine"): GESTURE_PHRASES["THUMBS_UP"],
    ("en", "no thank you"): GESTURE_PHRASES["THUMBS_DOWN"],
    ("en", "i need help"): GESTURE_PHRASES["CLOSED_FIST"],
    ("en", "thank you"): GESTURE_PHRASES["VICTORY"],
    ("en", "thanks"): GESTURE_PHRASES["VICTORY"],
    ("en", "i love you"): GESTURE_PHRASES["I_LOVE_YOU"],
    ("en", "ok"): GESTURE_PHRASES["OK_SIGN"],
    ("en", "okay"): GESTURE_PHRASES["OK_SIGN"],
    ("en", "i'm fine"): GESTURE_PHRASES["THUMBS_UP"],
    ("en", "i'm happy"): GESTURE_PHRASES["DOUBLE_THUMBS_UP"],
    ("en", "lets talk"): {"en": "Let's talk.", "hi": "आइए बात करते हैं।", "es": "Hablemos."},
}
for (_src, _alias), _target_entry in _ALIASES.items():
    _clean_entry = {"en": _target_entry["en"], "hi": _target_entry["hi"], "es": _target_entry["es"]}
    _DIRECTIONAL_INDEX.setdefault((_src, _alias), _clean_entry)
    _ANY_LANG_INDEX.setdefault(_alias, (_src, _clean_entry))


def detect_source_language(text: str) -> LanguageCode:
    """Detect whether text is Hindi, Spanish, or English reliably."""
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"

    norm = _normalize_phrase(text)
    if norm in _ANY_LANG_INDEX:
        lang = _ANY_LANG_INDEX[norm][0]
        if lang in ("en", "hi", "es"):
            return lang  # type: ignore[return-value]

    if _SPANISH_MARKERS.search(text):
        return "es"

    tokens = set(re.findall(r"[a-záéíóúüñ]+", text.lower()))
    es_hits = len(tokens & _SPANISH_WORDS)
    if es_hits >= 2 or (len(tokens) <= 3 and es_hits >= 1):
        return "es"

    return "en"


def get_gesture_translations(gesture_key: str) -> Optional[dict[str, str]]:
    item = GESTURE_PHRASES.get(gesture_key)
    if not item:
        return None
    return {"en": item["en"], "hi": item["hi"], "es": item["es"]}


def get_gesture_sentence(gesture_key: str, language: LanguageCode = "en") -> Optional[str]:
    item = GESTURE_PHRASES.get(gesture_key)
    if not item:
        return None
    return item.get(language, item["en"])


def _lookup_verified_sentence(
    sentence: str, source_language: Optional[LanguageCode] = None
) -> Optional[tuple[str, dict[str, str]]]:
    norm = _normalize_phrase(sentence)
    if not norm:
        return None
    if source_language and (source_language, norm) in _DIRECTIONAL_INDEX:
        return source_language, _DIRECTIONAL_INDEX[(source_language, norm)]
    return _ANY_LANG_INDEX.get(norm)


_TRANSLATION_CACHE: dict[tuple[str, str, str, str], tuple[str, str]] = {}
_MAX_CACHE_ENTRIES = 512
_BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/plain, */*",
}


def _cache_store(
    key: tuple[str, str, str, str], translated: str, method: str
) -> None:
    if len(_TRANSLATION_CACHE) >= _MAX_CACHE_ENTRIES:
        _TRANSLATION_CACHE.pop(next(iter(_TRANSLATION_CACHE)))
    _TRANSLATION_CACHE[key] = (translated, method)


def _is_meaningful_translation(
    source_text: str,
    candidate: str,
    source_language: LanguageCode,
    target_language: LanguageCode,
) -> bool:
    if not candidate or not candidate.strip():
        return False
    if source_language == target_language:
        return True
    words = source_text.strip().split()
    if len(words) >= 2 and candidate.strip().lower() == source_text.strip().lower():
        return False
    return True


async def _query_google_free(
    text: str,
    target_language: LanguageCode,
    source_language: LanguageCode,
    timeout_seconds: float,
) -> tuple[Optional[str], Optional[str], str]:
    params = {
        "client": "gtx",
        "sl": source_language,
        "tl": target_language,
        "dt": "t",
        "q": text,
    }
    try:
        async with httpx.AsyncClient(
            timeout=timeout_seconds, headers=_BROWSER_HEADERS
        ) as client:
            resp = await client.get(
                "https://translate.googleapis.com/translate_a/single",
                params=params,
            )
            if resp.status_code == 200:
                data = resp.json()
                segments = data[0] if isinstance(data, list) and data else None
                if isinstance(segments, list):
                    joined = "".join(
                        seg[0]
                        for seg in segments
                        if isinstance(seg, list) and seg and isinstance(seg[0], str)
                    ).strip()
                    cleaned = html.unescape(joined)
                    if _is_meaningful_translation(
                        text, cleaned, source_language, target_language
                    ):
                        return cleaned, None, "google_translate_api"
                return None, "Google Translate returned an empty response.", "external_error"
            return None, f"Translation provider returned HTTP {resp.status_code}.", "external_error"
    except httpx.TimeoutException:
        return None, "Translation service timed out. Please check your internet connection.", "external_timeout"
    except Exception:
        return None, "Translation service is unavailable offline. Predefined phrase demo mode remains available.", "external_unreachable"


async def _query_google_clients5(
    text: str,
    target_language: LanguageCode,
    source_language: LanguageCode,
    timeout_seconds: float,
) -> tuple[Optional[str], Optional[str], str]:
    params = {
        "client": "dict-chrome-ex",
        "sl": source_language,
        "tl": target_language,
        "q": text,
    }
    try:
        async with httpx.AsyncClient(
            timeout=timeout_seconds, headers=_BROWSER_HEADERS
        ) as client:
            resp = await client.get(
                "https://clients5.google.com/translate_a/t",
                params=params,
            )
            if resp.status_code == 200:
                data = resp.json()
                extracted = ""
                if isinstance(data, list) and data:
                    first = data[0]
                    if isinstance(first, str):
                        extracted = " ".join(s for s in data if isinstance(s, str)).strip()
                    elif isinstance(first, list) and first and isinstance(first[0], str):
                        extracted = str(first[0]).strip()
                cleaned = html.unescape(extracted)
                if _is_meaningful_translation(
                    text, cleaned, source_language, target_language
                ):
                    return cleaned, None, "google_clients5_api"
                return None, "Secondary translation endpoint returned empty output.", "external_error"
            return None, f"Translation provider returned HTTP {resp.status_code}.", "external_error"
    except httpx.TimeoutException:
        return None, "Translation service timed out. Please check your internet connection.", "external_timeout"
    except Exception:
        return None, "Translation service is unavailable offline. Predefined phrase demo mode remains available.", "external_unreachable"


async def _query_mymemory(
    text: str,
    target_language: LanguageCode,
    source_language: LanguageCode,
    timeout_seconds: float,
    email: str = "",
) -> tuple[Optional[str], Optional[str], str]:
    params = {"q": text, "langpair": f"{source_language}|{target_language}"}
    if email:
        params["de"] = email
    try:
        async with httpx.AsyncClient(
            timeout=timeout_seconds, headers=_BROWSER_HEADERS
        ) as client:
            resp = await client.get("https://api.mymemory.translated.net/get", params=params)
            if resp.status_code == 200:
                data = resp.json()
                status_code = data.get("responseStatus")
                translated = data.get("responseData", {}).get("translatedText")
                if status_code == 200 and isinstance(translated, str):
                    cleaned = html.unescape(translated).strip()
                    if _is_meaningful_translation(
                        text, cleaned, source_language, target_language
                    ):
                        return cleaned, None, "mymemory_api"
                details = data.get("responseDetails") or "Translation provider error."
                return None, f"Translation service error: {details}", "external_error"
            return None, f"Translation provider returned HTTP {resp.status_code}.", "external_error"
    except httpx.TimeoutException:
        return None, "Translation service timed out. Please check your internet connection.", "external_timeout"
    except Exception:
        return None, "Translation service is unavailable offline. Predefined phrase demo mode remains available.", "external_unreachable"


async def _query_external_translator(
    text: str,
    target_language: LanguageCode,
    source_language: LanguageCode,
) -> tuple[Optional[str], Optional[str], str]:
    """Query configured server-side translation provider with automatic fallback. Returns (text, error_note, method)."""
    settings = get_settings()
    provider = settings.TRANSLATION_PROVIDER

    if provider == "none" and not settings.TRANSLATION_API_URL:
        return (
            None,
            "Translation API is disabled (TRANSLATION_PROVIDER=none). Configure TRANSLATION_PROVIDER=auto or TRANSLATION_API_URL in backend/.env for arbitrary text; predefined phrase demo mode remains active.",
            "offline_unconfigured",
        )

    cache_key = (provider, source_language, target_language, text)
    if cache_key in _TRANSLATION_CACHE:
        cached_text, cached_method = _TRANSLATION_CACHE[cache_key]
        return cached_text, None, cached_method

    # Explicit custom LibreTranslate-compatible URL takes precedence when configured
    if settings.TRANSLATION_API_URL or provider == "libretranslate":
        url = settings.TRANSLATION_API_URL
        if not url:
            return (
                None,
                "TRANSLATION_PROVIDER=libretranslate requires TRANSLATION_API_URL in backend/.env.",
                "offline_unconfigured",
            )
        payload = {
            "q": text,
            "source": source_language,
            "target": target_language,
            "format": "text",
        }
        if settings.TRANSLATION_API_KEY:
            payload["api_key"] = settings.TRANSLATION_API_KEY
        try:
            async with httpx.AsyncClient(timeout=settings.TRANSLATION_TIMEOUT_SECONDS) as client:
                resp = await client.post(url, json=payload)
                if resp.status_code == 200:
                    data = resp.json()
                    translated = data.get("translatedText") or data.get("translated_text")
                    if isinstance(translated, str) and translated.strip():
                        cleaned = translated.strip()
                        _cache_store(cache_key, cleaned, "libretranslate_api")
                        return cleaned, None, "libretranslate_api"
                return None, f"External translation server returned HTTP {resp.status_code}.", "external_error"
        except httpx.TimeoutException:
            return None, "Translation service timed out. Please try again.", "external_timeout"
        except Exception:
            return None, "Translation service is currently unreachable.", "external_unreachable"

    if provider == "google_cloud":
        if not settings.TRANSLATION_API_KEY:
            return (
                None,
                "TRANSLATION_PROVIDER=google_cloud requires TRANSLATION_API_KEY in backend/.env.",
                "offline_unconfigured",
            )
        try:
            async with httpx.AsyncClient(timeout=settings.TRANSLATION_TIMEOUT_SECONDS) as client:
                resp = await client.post(
                    "https://translation.googleapis.com/language/translate/v2",
                    params={"key": settings.TRANSLATION_API_KEY},
                    json={"q": text, "source": source_language, "target": target_language, "format": "text"},
                )
                if resp.status_code == 200:
                    translations = resp.json().get("data", {}).get("translations", [])
                    if translations and translations[0].get("translatedText"):
                        cleaned = html.unescape(translations[0]["translatedText"]).strip()
                        _cache_store(cache_key, cleaned, "google_cloud_api")
                        return cleaned, None, "google_cloud_api"
                return None, f"Google Cloud Translate returned HTTP {resp.status_code}.", "external_error"
        except httpx.TimeoutException:
            return None, "Translation service timed out. Please try again.", "external_timeout"
        except Exception:
            return None, "Translation service is currently unreachable.", "external_unreachable"

    if provider in ("auto", "google_free", "google"):
        translated, err_note, method = await _query_google_free(
            text, target_language, source_language, settings.TRANSLATION_TIMEOUT_SECONDS
        )
        if translated is not None:
            _cache_store(cache_key, translated, method)
            return translated, None, method

        c5_text, c5_err, c5_method = await _query_google_clients5(
            text, target_language, source_language, settings.TRANSLATION_TIMEOUT_SECONDS
        )
        if c5_text is not None:
            _cache_store(cache_key, c5_text, c5_method)
            return c5_text, None, c5_method

        if provider == "auto":
            mm_text, mm_err, mm_method = await _query_mymemory(
                text,
                target_language,
                source_language,
                settings.TRANSLATION_TIMEOUT_SECONDS,
                settings.TRANSLATION_API_EMAIL,
            )
            if mm_text is not None:
                _cache_store(cache_key, mm_text, mm_method)
                return mm_text, None, mm_method
            final_method = (
                "external_timeout"
                if "external_timeout" in (method, c5_method, mm_method)
                else mm_method
            )
            return None, err_note or c5_err or mm_err, final_method

        return None, err_note or c5_err, method if method == "external_timeout" else c5_method

    if provider == "mymemory":
        mm_text, mm_err, mm_method = await _query_mymemory(
            text,
            target_language,
            source_language,
            settings.TRANSLATION_TIMEOUT_SECONDS,
            settings.TRANSLATION_API_EMAIL,
        )
        if mm_text is not None:
            _cache_store(cache_key, mm_text, mm_method)
            return mm_text, None, mm_method

        # Automatic fallback when MyMemory hits HTTP 429 or shared-IP rate limits
        g_text, g_err, g_method = await _query_google_free(
            text, target_language, source_language, settings.TRANSLATION_TIMEOUT_SECONDS
        )
        if g_text is not None:
            _cache_store(cache_key, g_text, g_method)
            return g_text, None, g_method

        c5_text, c5_err, c5_method = await _query_google_clients5(
            text, target_language, source_language, settings.TRANSLATION_TIMEOUT_SECONDS
        )
        if c5_text is not None:
            _cache_store(cache_key, c5_text, c5_method)
            return c5_text, None, c5_method

        if "external_timeout" in (mm_method, g_method, c5_method):
            return None, mm_err or g_err or c5_err, "external_timeout"
        return None, mm_err or g_err or c5_err, mm_method

    return (
        None,
        f"Unsupported TRANSLATION_PROVIDER '{provider}' in backend/.env.",
        "offline_unconfigured",
    )


async def translate_text(
    text: str,
    target_language: LanguageCode,
    source_language: Optional[SourceLanguageInput] = None,
) -> TranslateResponse:
    """Translate verified phrases offline or arbitrary sentences via configured backend API."""
    stripped = text.strip()
    if not stripped:
        return TranslateResponse(
            original_text=text,
            translated_text="",
            translated=True,
            source_language=None if source_language == "auto" else source_language,
            target_language=target_language,
            method="empty",
            is_verified_phrase=True,
        )

    resolved_source: LanguageCode
    if source_language in ("en", "hi", "es"):
        resolved_source = source_language  # type: ignore[assignment]
    else:
        resolved_source = detect_source_language(stripped)

    if resolved_source == target_language:
        return TranslateResponse(
            original_text=stripped,
            translated_text=stripped,
            translated=True,
            source_language=resolved_source,
            target_language=target_language,
            method="same_language",
            is_verified_phrase=True,
        )

    # 1. Single-phrase verified lookup
    direct = _lookup_verified_sentence(stripped, source_language=resolved_source)
    if direct:
        detected_src, entry = direct
        return TranslateResponse(
            original_text=stripped,
            translated_text=entry[target_language],
            translated=True,
            source_language=resolved_source or detected_src,
            target_language=target_language,
            method="verified_phrasebook",
            is_verified_phrase=True,
        )

    # 2. Multi-sentence verified phrasebook lookup
    parts = [p.strip() for p in re.split(r"(?<=[.!?।])\s+|\n+", stripped) if p.strip()]
    if len(parts) > 1:
        translated_parts: list[str] = []
        all_verified = True
        for part in parts:
            match = _lookup_verified_sentence(part, source_language=resolved_source)
            if match:
                translated_parts.append(match[1][target_language])
            else:
                all_verified = False
                break
        if all_verified:
            return TranslateResponse(
                original_text=stripped,
                translated_text=" ".join(translated_parts),
                translated=True,
                source_language=resolved_source,
                target_language=target_language,
                method="verified_phrasebook_multi",
                is_verified_phrase=True,
            )

    # 3. Real arbitrary-sentence translation via configured backend API
    external, err_note, method = await _query_external_translator(
        stripped, target_language, resolved_source
    )
    if external is not None:
        return TranslateResponse(
            original_text=stripped,
            translated_text=external,
            translated=True,
            source_language=resolved_source,
            target_language=target_language,
            method=method,
            is_verified_phrase=False,
        )

    # 4. Never fabricate fake translations — return clear diagnostic message
    return TranslateResponse(
        original_text=stripped,
        translated_text="",
        translated=False,
        source_language=resolved_source,
        target_language=target_language,
        method=method,
        is_verified_phrase=False,
        note=err_note,
    )
