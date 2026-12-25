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
