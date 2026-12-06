import { useCallback, useEffect, useRef, useState } from 'react'
import { getLanguageMeta } from '../constants/languages'
import { isSpeechRecognitionSupported } from '../services/speech'

export function useSpeechToText({ language = 'en', onFinalCaption } = {}) {
  const supported = isSpeechRecognitionSupported()
  const recognitionRef = useRef(null)
  const shouldListenRef = useRef(false)
  const interimRef = useRef('')
  const onFinalRef = useRef(onFinalCaption)

  useEffect(() => {
    onFinalRef.current = onFinalCaption
  }, [onFinalCaption])

  const [isListening, setIsListening] = useState(false)
  const [finalTranscript, setFinalTranscript] = useState('')
  const [interimTranscript, setInterimTranscript] = useState('')
  const [error, setError] = useState('')
  const [statusLabel, setStatusLabel] = useState('Ready')

  const effectiveLangCode = language === 'auto' ? 'en' : language

  const stopListening = useCallback(() => {
    shouldListenRef.current = false
    setIsListening(false)
    // Promote any unfinalized interim speech when the user clicks Stop Speaking
    const leftover = interimRef.current.trim()
    if (leftover) {
      setFinalTranscript((prev) => (prev ? `${prev} ${leftover}` : leftover))
      setStatusLabel('Speech recognized.')
      onFinalRef.current?.(leftover)
      interimRef.current = ''
    } else {
      setStatusLabel('Stopped listening.')
    }
    setInterimTranscript('')
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // ignore
      }
      recognitionRef.current = null
    }
  }, [])

  const startListening = useCallback(() => {
    setError('')
    if (!supported) {
      const msg =
        'Speech recognition unavailable in this browser. Please use Google Chrome or Microsoft Edge, or type text manually.'
      setError(msg)
      setStatusLabel('Speech recognition unavailable.')
      return false
    }

    const SpeechRecognitionCtor =
      window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognitionCtor) return false

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // ignore
      }
    }

    const recognition = new SpeechRecognitionCtor()
    recognition.lang = getLanguageMeta(effectiveLangCode).speechLang
    recognition.continuous = true
    recognition.interimResults = true

    recognition.onstart = () => {
      setIsListening(true)
      setError('')
      setStatusLabel('Listening...')
    }

    recognition.onresult = (event) => {
      let interim = ''
      let newFinal = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i]
        const text = res[0]?.transcript || ''
        if (res.isFinal) {
          newFinal += `${text} `
        } else {
          interim += text
        }
      }
      interimRef.current = interim.trim()
      setInterimTranscript(interim.trim())
      if (newFinal.trim()) {
        const clean = newFinal.trim()
        interimRef.current = ''
        setFinalTranscript((prev) => (prev ? `${prev} ${clean}` : clean))
        setStatusLabel('Speech recognized.')
        if (onFinalRef.current) {
          onFinalRef.current(clean)
        }
      }
    }

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('Microphone permission denied. Please allow microphone access in your browser site settings.')
        setStatusLabel('Microphone permission denied.')
        shouldListenRef.current = false
        setIsListening(false)
      } else if (event.error === 'audio-capture') {
        setError('No microphone device detected or microphone is busy in another app.')
        setStatusLabel('Microphone unavailable.')
        shouldListenRef.current = false
        setIsListening(false)
      } else if (event.error === 'network') {
        setError(
          'Speech recognition unavailable: browser speech service could not connect (Chrome/Edge SpeechRecognition requires internet access).'
        )
        setStatusLabel('Speech recognition unavailable.')
        shouldListenRef.current = false
        setIsListening(false)
      } else if (event.error === 'no-speech') {
        // harmless pause between spoken phrases
      } else if (event.error !== 'aborted') {
        setError(`Speech recognition error: ${event.error}`)
        setStatusLabel('Speech recognition error.')
      }
    }

    recognition.onend = () => {
      if (shouldListenRef.current) {
        try {
          recognition.start()
        } catch {
          shouldListenRef.current = false
          setIsListening(false)
        }
      } else {
        setIsListening(false)
      }
    }

    shouldListenRef.current = true
    recognitionRef.current = recognition
    try {
      recognition.start()
      return true
    } catch (err) {
      shouldListenRef.current = false
      setIsListening(false)
      setError(err?.message || 'Unable to start speech recognition.')
      setStatusLabel('Speech recognition unavailable.')
      return false
    }
  }, [effectiveLangCode, supported])

  useEffect(() => {
    if (isListening) {
      stopListening()
      const t = setTimeout(() => startListening(), 150)
      return () => clearTimeout(t)
    }
  }, [effectiveLangCode]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      shouldListenRef.current = false
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop()
        } catch {
          // ignore
        }
      }
    }
  }, [])

  const resetTranscript = useCallback(() => {
    interimRef.current = ''
    setFinalTranscript('')
    setInterimTranscript('')
    setError('')
    setStatusLabel('Ready')
  }, [])

  return {
    supported,
    isListening,
    finalTranscript,
    interimTranscript,
    error,
    statusLabel,
    effectiveLangCode,
    startListening,
    stopListening,
    resetTranscript,
  }
}
