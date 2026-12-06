import { getLanguageMeta } from '../constants/languages'

// Module-level reference keeps the active SpeechSynthesisUtterance alive so Chrome GC cannot drop onend
let activeUtteranceRef = null

export function isSpeechSynthesisSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window
  )
}

export function getAllVoices() {
  if (!isSpeechSynthesisSupported()) return []
  return window.speechSynthesis.getVoices() || []
}

export function getAvailableVoicesForLanguage(languageCode) {
  const voices = getAllVoices()
  const meta = getLanguageMeta(languageCode)
  const prefix = meta.code.toLowerCase()
  return voices.filter((v) => v.lang?.toLowerCase().startsWith(prefix))
}

export function resolveVoiceForLanguage(languageCode, preferredVoiceURI = '') {
  const voices = getAllVoices()
  const meta = getLanguageMeta(languageCode)

  if (preferredVoiceURI && preferredVoiceURI !== 'backend_tts') {
    const explicit = voices.find((v) => v.voiceURI === preferredVoiceURI)
    if (explicit) {
      return { voice: explicit, isNativeMatch: explicit.lang?.toLowerCase().startsWith(meta.code.toLowerCase()) }
    }
  }

  const exact = voices.find(
    (v) => v.lang?.toLowerCase() === meta.speechLang.toLowerCase()
  )
  if (exact) return { voice: exact, isNativeMatch: true }

  const alt = voices.find((v) =>
    meta.altSpeechLangs.some((tag) =>
      v.lang?.toLowerCase().startsWith(tag.toLowerCase())
    )
  )
  if (alt) return { voice: alt, isNativeMatch: true }

  return { voice: null, isNativeMatch: false }
}

export function speakText(
  text,
  languageCode = 'en',
  {
    voiceURI = '',
    rate = 1.0,
    volume = 1.0,
    allowFallbackVoice = true,
    onStart,
    onEnd,
    onPause,
    onResume,
    onError,
  } = {}
) {
  const cleaned = (text || '').trim()
  if (!cleaned) {
    return { ok: false, error: 'Nothing to speak. Text input is empty.' }
  }
  if (!isSpeechSynthesisSupported()) {
    return {
      ok: false,
      error: 'Text-to-Speech (SpeechSynthesis API) is not supported in this browser.',
    }
  }

  try {
    const synth = window.speechSynthesis
    const wasBusy = synth.speaking || synth.pending || synth.paused
    if (wasBusy) {
      synth.cancel()
      synth.resume?.()
    }

    const meta = getLanguageMeta(languageCode)
    const { voice, isNativeMatch } = resolveVoiceForLanguage(languageCode, voiceURI)

    if (!voice && !allowFallbackVoice) {
      return {
        ok: false,
        missingTargetVoice: true,
        error: `Target language voice (${meta.label} / ${meta.speechLang}) is unavailable in this browser.`,
      }
    }

    const utterance = new window.SpeechSynthesisUtterance(cleaned)
    utterance.lang = voice ? voice.lang : meta.speechLang
    utterance.rate = Math.min(2.0, Math.max(0.5, Number(rate) || 1.0))
    utterance.volume = Math.min(1.0, Math.max(0.0, Number(volume)))
    if (voice) {
      utterance.voice = voice
    }

    activeUtteranceRef = utterance

    utterance.onstart = () => {
      onStart?.()
    }
    utterance.onend = () => {
      if (activeUtteranceRef === utterance) activeUtteranceRef = null
      onEnd?.()
    }
    utterance.onpause = () => {
      onPause?.()
    }
    utterance.onresume = () => {
      onResume?.()
    }
    utterance.onerror = (evt) => {
      if (activeUtteranceRef === utterance) activeUtteranceRef = null
      if (evt?.error !== 'canceled' && evt?.error !== 'interrupted') {
        onError?.(evt?.error || 'Speech synthesis error')
      }
    }

    const dispatch = () => {
      synth.speak(utterance)
    }
    if (wasBusy) {
      setTimeout(dispatch, 45)
    } else {
      dispatch()
    }

    return {
      ok: true,
      voiceName: voice?.name || `Browser default (${meta.speechLang})`,
      hasNativeLanguageVoice: isNativeMatch,
      missingTargetVoice: !isNativeMatch,
    }
  } catch (err) {
    return { ok: false, error: err?.message || 'Speech synthesis failed.' }
  }
}

export function pauseSpeaking() {
  if (isSpeechSynthesisSupported() && window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
    window.speechSynthesis.pause()
    return true
  }
  return false
}

export function resumeSpeaking() {
  if (isSpeechSynthesisSupported() && window.speechSynthesis.paused) {
    window.speechSynthesis.resume()
    return true
  }
  return false
}

export function stopSpeaking() {
  activeUtteranceRef = null
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel()
  }
}

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
}
