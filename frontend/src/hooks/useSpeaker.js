import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getLanguageMeta } from '../constants/languages'
import { synthesizeBackendSpeech } from '../services/api'
import {
  getAllVoices,
  getAvailableVoicesForLanguage,
  isSpeechSynthesisSupported,
  pauseSpeaking as pauseBrowserSpeech,
  resolveVoiceForLanguage,
  resumeSpeaking as resumeBrowserSpeech,
  speakText,
  stopSpeaking as stopBrowserSpeech,
} from '../services/speech'

export function useSpeaker({
  initialLanguage = 'en',
  backendTtsEnabled = true,
} = {}) {
  const browserSupported = isSpeechSynthesisSupported()

  const [voiceLanguage, setVoiceLanguage] = useState(initialLanguage)
  const [allVoices, setAllVoices] = useState(() => getAllVoices())
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('')
  const [rate, setRate] = useState(1.0)
  const [volume, setVolume] = useState(1.0)
  const [status, setStatus] = useState('idle') // 'idle' | 'loading' | 'speaking' | 'paused' | 'stopped' | 'completed' | 'error'
  const [statusMessage, setStatusMessage] = useState('Speaker ready.')
  const [engineUsed, setEngineUsed] = useState('') // 'browser' | 'backend'

  const audioRef = useRef(null)
  const audioUrlRef = useRef('')

  // Load voices & listen for async voiceschanged (critical in Chrome/Edge)
  useEffect(() => {
    if (!browserSupported) return
    const refresh = () => {
      const list = getAllVoices()
      setAllVoices(list)
    }
    refresh()
    window.speechSynthesis.addEventListener?.('voiceschanged', refresh)
    const fallbackPoll = setTimeout(refresh, 400)
    return () => {
      clearTimeout(fallbackPoll)
      window.speechSynthesis.removeEventListener?.('voiceschanged', refresh)
    }
  }, [browserSupported])

  const matchingVoices = useMemo(
    () => getAvailableVoicesForLanguage(voiceLanguage),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [voiceLanguage, allVoices]
  )

  const targetVoiceAvailable = matchingVoices.length > 0

  const cleanupAudioElement = useCallback(() => {
    if (audioRef.current) {
      try {
        audioRef.current.pause()
        audioRef.current.onended = null
        audioRef.current.onerror = null
        audioRef.current.src = ''
      } catch {
        // ignore
      }
      audioRef.current = null
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = ''
    }
  }, [])

  const stop = useCallback(() => {
    stopBrowserSpeech()
    cleanupAudioElement()
    setStatus('stopped')
    setStatusMessage('Playback stopped.')
  }, [cleanupAudioElement])

  const speak = useCallback(
    async (text, overrideLang = null) => {
      const lang = overrideLang || voiceLanguage
      if (overrideLang && overrideLang !== voiceLanguage) {
        setVoiceLanguage(overrideLang)
      }
      const cleaned = (text || '').trim()
      if (!cleaned) {
        setStatus('error')
        setStatusMessage('Nothing to speak. Please enter or translate text first.')
        return { ok: false }
      }

      stopBrowserSpeech()
      cleanupAudioElement()

      const meta = getLanguageMeta(lang)
      const explicitBrowserChoice =
        selectedVoiceURI && selectedVoiceURI !== 'backend_tts'
      const { voice: matchedVoice, isNativeMatch } = resolveVoiceForLanguage(
        lang,
        explicitBrowserChoice ? selectedVoiceURI : ''
      )

      const shouldUseBackend =
        selectedVoiceURI === 'backend_tts' ||
        (!explicitBrowserChoice && !isNativeMatch && backendTtsEnabled)

      if (shouldUseBackend) {
        setStatus('loading')
        setStatusMessage(
          isNativeMatch
            ? `Generating ${meta.label} audio via Backend TTS...`
            : `Target language voice unavailable in browser — generating ${meta.label} audio via Backend TTS...`
        )
        try {
          const blob = await synthesizeBackendSpeech(cleaned, lang, rate < 0.8)
          const url = URL.createObjectURL(blob)
          audioUrlRef.current = url
          const audio = new Audio(url)
          audio.volume = volume
          audio.playbackRate = Math.min(2.0, Math.max(0.5, rate))
          audioRef.current = audio
          setEngineUsed('backend')

          audio.onended = () => {
            setStatus('completed')
            setStatusMessage(`Finished speaking (${meta.label}) via Backend TTS.`)
          }
          audio.onerror = () => {
            setStatus('error')
            setStatusMessage('Audio playback failed in browser.')
          }

          await audio.play()
          setStatus('speaking')
          setStatusMessage(
            !isNativeMatch
              ? `Speaking (${meta.label}) via Backend TTS (browser ${meta.speechLang} voice unavailable)...`
              : `Speaking (${meta.label}) via Backend TTS...`
          )
          return { ok: true, engine: 'backend' }
        } catch (err) {
          // If backend TTS fails and a fallback browser voice exists, clearly inform the user
          setStatus('error')
          setStatusMessage(
            err?.message ||
              `Target language voice (${meta.label}) unavailable in browser and Backend TTS failed.`
          )
          return { ok: false, error: err?.message }
        }
      }

      // Browser SpeechSynthesis path
      if (!browserSupported) {
        setStatus('error')
        setStatusMessage(
          'SpeechSynthesis API is not supported in this browser and Backend TTS is disabled.'
        )
        return { ok: false }
      }

      if (!matchedVoice && !isNativeMatch) {
        // User explicitly avoided backend TTS or backend TTS is disabled
        const fallbackVoices = getAllVoices()
        if (fallbackVoices.length === 0) {
          setStatus('error')
          setStatusMessage(`Target language voice unavailable (${meta.label}).`)
          return { ok: false }
        }
      }

      setEngineUsed('browser')
      const res = speakText(cleaned, lang, {
        voiceURI: explicitBrowserChoice ? selectedVoiceURI : '',
        rate,
        volume,
        allowFallbackVoice: Boolean(explicitBrowserChoice),
        onStart: () => {
          setStatus('speaking')
          setStatusMessage(
            `Speaking (${meta.label}) via ${matchedVoice?.name || 'browser voice'}...`
          )
        },
        onEnd: () => {
          setStatus('completed')
          setStatusMessage('Finished speaking.')
        },
        onPause: () => {
          setStatus('paused')
          setStatusMessage('Speech paused.')
        },
        onResume: () => {
          setStatus('speaking')
          setStatusMessage('Resumed speaking...')
        },
        onError: (errMsg) => {
          setStatus('error')
          setStatusMessage(`Speech error: ${errMsg}`)
        },
      })

      if (!res.ok) {
        setStatus('error')
        setStatusMessage(res.error)
      } else {
        setStatus('speaking')
        setStatusMessage(
          res.missingTargetVoice
            ? `Target language voice (${meta.speechLang}) unavailable; speaking with fallback voice ${res.voiceName}.`
            : `Speaking (${meta.label}) via ${res.voiceName}...`
        )
      }
      return res
    },
    [
      backendTtsEnabled,
      browserSupported,
      cleanupAudioElement,
      rate,
      selectedVoiceURI,
      voiceLanguage,
      volume,
    ]
  )

  const pause = useCallback(() => {
    if (engineUsed === 'backend' && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause()
      setStatus('paused')
      setStatusMessage('Speech paused.')
      return true
    }
    if (pauseBrowserSpeech()) {
      setStatus('paused')
      setStatusMessage('Speech paused.')
      return true
    }
    return false
  }, [engineUsed])

  const resume = useCallback(async () => {
    if (engineUsed === 'backend' && audioRef.current && audioRef.current.paused) {
      await audioRef.current.play()
      setStatus('speaking')
      setStatusMessage('Resumed speaking...')
      return true
    }
    if (resumeBrowserSpeech()) {
      setStatus('speaking')
      setStatusMessage('Resumed speaking...')
      return true
    }
    return false
  }, [engineUsed])

  // Apply live volume & speed updates on active HTML5 audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.min(1.0, Math.max(0.0, volume))
      audioRef.current.playbackRate = Math.min(2.0, Math.max(0.5, rate))
    }
  }, [volume, rate])

  useEffect(() => {
    return () => {
      stopBrowserSpeech()
      cleanupAudioElement()
    }
  }, [cleanupAudioElement])

  return {
    browserSupported,
    voiceLanguage,
    setVoiceLanguage,
    allVoices,
    matchingVoices,
    targetVoiceAvailable,
    selectedVoiceURI,
    setSelectedVoiceURI,
    rate,
    setRate,
    volume,
    setVolume,
    status,
    statusMessage,
    engineUsed,
    speak,
    pause,
    resume,
    stop,
  }
}
