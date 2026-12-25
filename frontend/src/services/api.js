const DEFAULT_API_BASE =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:8000'

const DEFAULT_WS_BASE =
  import.meta.env.VITE_WS_BASE_URL?.replace(/\/$/, '') ||
  DEFAULT_API_BASE.replace(/^http/, 'ws')

export const API_BASE_URL = DEFAULT_API_BASE
export const WS_BASE_URL = DEFAULT_WS_BASE

async function requestJson(path, options = {}) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })
  if (!res.ok) {
    let detail = `Request failed with status ${res.status}`
    try {
      const errBody = await res.json()
      detail = errBody.detail || errBody.message || detail
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail)
  }
  return res.json()
}

export function fetchHealth() {
  return requestJson('/api/health')
}

export function fetchSupportedGestures() {
  return requestJson('/api/gesture/supported')
}

export function fetchGestureLibrary() {
  return requestJson('/api/gesture/library')
}

export function recognizeImageFrame(imageBase64, language = 'en') {
  return requestJson('/api/gesture/recognize', {
    method: 'POST',
    body: JSON.stringify({ image_base64: imageBase64, language }),
  })
}

export function classifyLandmarksRest(
  handsLandmarks,
  handedness = null,
  presenceScores = [],
  language = 'en'
) {
  const firstHand = handsLandmarks?.[0]
  if (!Array.isArray(firstHand) || firstHand.length !== 21) {
    return Promise.resolve({
      hand_detected: false,
      hands_count: 0,
      processing_ms: 0,
      status_message: 'No hand detected. Position your hand clearly inside the frame.',
    })
  }
  const secondHand = handsLandmarks?.[1]
  return requestJson('/api/gesture/classify-landmarks', {
    method: 'POST',
    body: JSON.stringify({
      landmarks: firstHand,
      second_hand_landmarks:
        Array.isArray(secondHand) && secondHand.length === 21 ? secondHand : null,
      handedness: Array.isArray(handedness) ? handedness.join(', ') : handedness || null,
      presence_score: typeof presenceScores?.[0] === 'number' ? presenceScores[0] : 0.92,
      second_presence_score:
        typeof presenceScores?.[1] === 'number' ? presenceScores[1] : 0.92,
      language,
    }),
  })
}

export function translateSentence(text, targetLanguage, sourceLanguage = null) {
  return requestJson('/api/translate', {
    method: 'POST',
    body: JSON.stringify({
      text,
      target_language: targetLanguage,
      source_language: sourceLanguage,
    }),
  })
}

function detectBrowserSourceLanguage(text) {
  if (/[\u0900-\u097F]/.test(text)) return 'hi'
  if (/[¿¡ñáéíóúü]/i.test(text)) return 'es'
  const lowerWords = new Set((text.toLowerCase().match(/[a-záéíóúüñ]+/g) || []))
  const esHints = ['hola', 'gracias', 'quiero', 'necesito', 'estoy', 'como', 'donde', 'agua', 'ayuda']
  const hits = esHints.filter((w) => lowerWords.has(w)).length
  if (hits >= 2 || (lowerWords.size <= 3 && hits >= 1)) return 'es'
  return 'en'
}

function isMeaningfulBrowserTranslation(sourceText, candidate, srcLang, tgtLang) {
  if (!candidate || typeof candidate !== 'string' || !candidate.trim()) return false
  if (srcLang === tgtLang) return true
  const words = sourceText.trim().split(/\s+/)
  if (words.length >= 2 && candidate.trim().toLowerCase() === sourceText.trim().toLowerCase()) {
    return false
  }
  return true
}

/**
 * Browser-side fallback when shared cloud hosting IPs (e.g., Render Free) receive HTTP 302 / 429
 * from external translation providers. Uses public unauthenticated CORS-enabled endpoints.
 */
export async function translateViaBrowserFallback(
  text,
  sourceLanguage = 'auto',
  targetLanguage = 'hi'
) {
  const trimmed = (text || '').trim()
  if (!trimmed) return null
  const srcLang =
    sourceLanguage && sourceLanguage !== 'auto'
      ? sourceLanguage
      : detectBrowserSourceLanguage(trimmed)

  if (srcLang === targetLanguage) {
    return {
      original_text: trimmed,
      translated_text: trimmed,
      translated: true,
      source_language: srcLang,
      target_language: targetLanguage,
      method: 'same_language',
      is_verified_phrase: false,
    }
  }

  // 1. Google Translate gtx endpoint (CORS enabled)
  try {
    const params = new URLSearchParams({
      client: 'gtx',
      sl: srcLang,
      tl: targetLanguage,
      dt: 't',
      q: trimmed,
    })
    const resp = await fetch(`https://translate.googleapis.com/translate_a/single?${params.toString()}`)
    if (resp?.ok) {
      const data = await resp.json()
      const segments = Array.isArray(data?.[0]) ? data[0] : []
      const joined = segments
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
        .join('')
        .trim()
      if (isMeaningfulBrowserTranslation(trimmed, joined, srcLang, targetLanguage)) {
        return {
          original_text: trimmed,
          translated_text: joined,
          translated: true,
          source_language: srcLang,
          target_language: targetLanguage,
          method: 'browser_google_fallback',
          is_verified_phrase: false,
        }
      }
    }
  } catch {
    // try next fallback
  }

  // 2. Google clients5 dict-chrome-ex endpoint (CORS enabled)
  try {
    const params = new URLSearchParams({
      client: 'dict-chrome-ex',
      sl: srcLang,
      tl: targetLanguage,
      q: trimmed,
    })
    const resp = await fetch(`https://clients5.google.com/translate_a/t?${params.toString()}`)
    if (resp?.ok) {
      const data = await resp.json()
      let extracted = ''
      if (Array.isArray(data) && data.length > 0) {
        if (typeof data[0] === 'string') {
          extracted = data.filter((x) => typeof x === 'string').join(' ').trim()
        } else if (Array.isArray(data[0]) && typeof data[0][0] === 'string') {
          extracted = data[0][0].trim()
        }
      }
      if (isMeaningfulBrowserTranslation(trimmed, extracted, srcLang, targetLanguage)) {
        return {
          original_text: trimmed,
          translated_text: extracted,
          translated: true,
          source_language: srcLang,
          target_language: targetLanguage,
          method: 'browser_clients5_fallback',
          is_verified_phrase: false,
        }
      }
    }
  } catch {
    // try next fallback
  }

  // 3. MyMemory public endpoint from user's browser IP (CORS enabled)
  try {
    const params = new URLSearchParams({
      q: trimmed,
      langpair: `${srcLang}|${targetLanguage}`,
    })
    const resp = await fetch(`https://api.mymemory.translated.net/get?${params.toString()}`)
    if (resp?.ok) {
      const data = await resp.json()
      const candidate = data?.responseData?.translatedText
      if (
        data?.responseStatus === 200 &&
        isMeaningfulBrowserTranslation(trimmed, candidate, srcLang, targetLanguage)
      ) {
        return {
          original_text: trimmed,
          translated_text: candidate.trim(),
          translated: true,
          source_language: srcLang,
          target_language: targetLanguage,
          method: 'browser_mymemory_fallback',
          is_verified_phrase: false,
        }
      }
    }
  } catch {
    // all fallbacks unavailable
  }

  return null
}

export function fetchTtsStatus() {
  return requestJson('/api/tts/status')
}

export async function synthesizeBackendSpeech(text, language = 'en', slow = false) {
  const res = await fetch(`${API_BASE_URL}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, language, slow }),
  })
  if (!res.ok) {
    let detail = `Backend TTS failed (${res.status})`
    try {
      const errBody = await res.json()
      detail = errBody.detail || detail
    } catch {
      // ignore
    }
    throw new Error(detail)
  }
  return res.blob()
}

export function fetchPhrasebook() {
  return requestJson('/api/translate/phrasebook')
}

export function createMeetingRoom(hostName = 'Host') {
  return requestJson('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ host_name: hostName }),
  })
}

export function fetchMeetingRoomInfo(roomId) {
  return requestJson(`/api/rooms/${encodeURIComponent(roomId.trim().toUpperCase())}`)
}

export function getGestureWebSocketUrl() {
  return `${WS_BASE_URL}/ws/gesture`
}

export function getRoomWebSocketUrl(roomId, { clientId, name, language }) {
  const params = new URLSearchParams({
    client_id: clientId,
    name: name || 'Participant',
    language: language || 'en',
  })
  return `${WS_BASE_URL}/ws/room/${encodeURIComponent(
    roomId.trim().toUpperCase()
  )}?${params.toString()}`
}
