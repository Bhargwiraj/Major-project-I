import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeftRight,
  Camera,
  CameraOff,
  CheckCircle,
  Delete,
  Hand,
  Languages,
  MessageSquarePlus,
  Pause,
  Play,
  Send,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react'
import {
  DEMO_GESTURES,
  GESTURE_CATEGORIES,
  PHRASE_LIBRARY,
  translateLocallyWithDirection,
} from '../constants/gestures'
import { useAppContext } from '../context/AppContext'
import { useGestureRecognizer } from '../hooks/useGestureRecognizer'
import { useSpeaker } from '../hooks/useSpeaker'
import { translateSentence, translateViaBrowserFallback } from '../services/api'
import LanguageSelector from '../components/LanguageSelector'
import StatusBadge from '../components/StatusBadge'

export default function GestureRecognitionPage() {
  const navigate = useNavigate()
  const {
    sourceLanguage,
    setSourceLanguage,
    targetLanguage,
    setTargetLanguage,
    backendStatus,
    addHistoryItem,
    activeRoomId,
    setPendingCallPayload,
  } = useAppContext()

  const [autoInsert, setAutoInsert] = useState(true)
  const [appendMode, setAppendMode] = useState(true)
  const [activeCategory, setActiveCategory] = useState('All')
  const [recognizedEntries, setRecognizedEntries] = useState([])
  const [manualTextOverride, setManualTextOverride] = useState(null)
  const [translatedOutput, setTranslatedOutput] = useState('')
  const [translationNote, setTranslationNote] = useState('')
  const [conversationItems, setConversationItems] = useState([])
  const [actionStatus, setActionStatus] = useState('')
  const [isTranslating, setIsTranslating] = useState(false)

  const speaker = useSpeaker({
    initialLanguage: targetLanguage,
    backendTtsEnabled: backendStatus.online ? backendStatus.backendTtsReady !== false : true,
  })

  const insertPhraseEntry = useCallback(
    ({ gestureKey = null, gestureName = null, translations, confidence = null, source = 'auto' }) => {
      const entry = {
        id: `ent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        gestureKey,
        gestureName: gestureName || 'Quick Phrase',
        translations,
        confidence,
        timestamp: new Date().toISOString(),
      }
      setManualTextOverride(null)
      setRecognizedEntries((prev) => (appendMode ? [...prev, entry] : [entry]))

      const origSentence = translations?.[sourceLanguage] || translations?.en || ''
      const transSentence = translations?.[targetLanguage] || origSentence
      addHistoryItem({
        type: gestureKey ? 'gesture' : 'translation',
        gestureKey,
        gestureName,
        text: origSentence,
        translatedText: transSentence,
        language: targetLanguage,
        confidence,
      })
      setActionStatus(
        `${
          source === 'manual'
            ? 'Manually confirmed'
            : source === 'phrase'
            ? 'Added quick phrase'
            : 'Stabilized'
        }: "${origSentence}" → "${transSentence}"`
      )
    },
    [addHistoryItem, appendMode, sourceLanguage, targetLanguage]
  )

  const handleGestureConfirmed = useCallback(
    (payload) => {
      insertPhraseEntry({
        gestureKey: payload.gestureKey,
        gestureName: payload.gestureName,
        translations: payload.translations,
        confidence: payload.confidence,
        source: payload.source,
      })
    },
    [insertPhraseEntry]
  )

  const {
    videoRef,
    overlayCanvasRef,
    cameraActive,
    cameraError,
    wsStatus,
    detectorMode,
    detection,
    stabilityProgress,
    cooldownRemainingMs,
    startCamera,
    stopCamera,
    confirmManualGesture,
    resetDetectionLock,
  } = useGestureRecognizer({
    language: sourceLanguage,
    autoInsert,
    stabilityThreshold: 4,
    cooldownMs: 2500,
    preferBrowserWasm: Boolean(backendStatus.online && !backendStatus.mediapipeReady),
    onGestureConfirmed: handleGestureConfirmed,
  })

  // Original message rendered dynamically in From Language
  const autoOriginalMessage = useMemo(() => {
    if (recognizedEntries.length === 0) return ''
    return recognizedEntries
      .map((entry) => entry.translations?.[sourceLanguage] || entry.translations?.en || '')
      .filter(Boolean)
      .join(' ')
  }, [recognizedEntries, sourceLanguage])

  // Translated message rendered dynamically in To Language when entries come from verified library
  const autoTranslatedMessage = useMemo(() => {
    if (recognizedEntries.length === 0) return ''
    return recognizedEntries
      .map((entry) => entry.translations?.[targetLanguage] || entry.translations?.en || '')
      .filter(Boolean)
      .join(' ')
  }, [recognizedEntries, targetLanguage])

  const originalMessage =
    manualTextOverride !== null ? manualTextOverride : autoOriginalMessage

  // Synchronize translatedOutput whenever entries, manualTextOverride, sourceLanguage, or targetLanguage changes
  useEffect(() => {
    if (manualTextOverride === null) {
      setTranslatedOutput(autoTranslatedMessage)
      setTranslationNote('')
      return
    }
    const trimmed = manualTextOverride.trim()
    if (!trimmed) {
      setTranslatedOutput('')
      setTranslationNote('')
      return
    }
    const local = translateLocallyWithDirection(trimmed, sourceLanguage, targetLanguage)
    if (local !== null) {
      setTranslatedOutput(local)
      setTranslationNote('')
    } else {
      setTranslatedOutput('')
      setTranslationNote(
        'Click "Translate" to query external translation (if configured), or pick a verified phrase.'
      )
    }
  }, [autoTranslatedMessage, manualTextOverride, sourceLanguage, targetLanguage])

  const handleSwapLanguages = () => {
    const prevFrom = sourceLanguage
    const prevTo = targetLanguage
    setSourceLanguage(prevTo)
    setTargetLanguage(prevFrom)
    speaker.setVoiceLanguage(prevFrom)
    speaker.setSelectedVoiceURI('')
    if (manualTextOverride !== null && translatedOutput) {
      setManualTextOverride(translatedOutput)
    }
  }

  const handleClearText = () => {
    setRecognizedEntries([])
    setManualTextOverride(null)
    setTranslatedOutput('')
    setTranslationNote('')
    resetDetectionLock()
    setActionStatus('Cleared recognized message.')
  }

  const handleBackspace = () => {
    if (manualTextOverride !== null) {
      const words = manualTextOverride.trimEnd().split(/\s+/)
      words.pop()
      const next = words.join(' ')
      setManualTextOverride(next)
      setActionStatus('Removed last word from message.')
      return
    }
    if (recognizedEntries.length === 0) {
      setActionStatus('Nothing to remove.')
      return
    }
    setRecognizedEntries((prev) => prev.slice(0, -1))
    resetDetectionLock()
    setActionStatus('Removed last recognized sentence.')
  }

  const handleSpeakTranslated = async () => {
    const textToSpeak = translatedOutput || originalMessage
    const langToSpeak = translatedOutput ? targetLanguage : sourceLanguage
    if (!textToSpeak.trim()) {
      setActionStatus('No recognized message to speak yet.')
      return
    }
    await speaker.speak(textToSpeak, langToSpeak)
  }

  const handleSpeakOriginal = async () => {
    if (!originalMessage.trim()) {
      setActionStatus('No original message to speak yet.')
      return
    }
    await speaker.speak(originalMessage, sourceLanguage)
  }

  const handleTranslate = async () => {
    if (!originalMessage.trim()) {
      setActionStatus('Perform a gesture, select a quick phrase, or enter text before translating.')
      return
    }
    setIsTranslating(true)
    try {
      const res = await translateSentence(originalMessage, targetLanguage, sourceLanguage)
      if (res.translated) {
        setTranslatedOutput(res.translated_text)
        setTranslationNote('')
        setActionStatus(`Translated (${sourceLanguage.toUpperCase()} → ${targetLanguage.toUpperCase()}) via ${res.method}.`)
        addHistoryItem({
          type: 'translation',
          text: originalMessage,
          translatedText: res.translated_text,
          language: targetLanguage,
        })
        return
      }

      if (res.method !== 'offline_unconfigured') {
        const fallback = await translateViaBrowserFallback(
          originalMessage,
          sourceLanguage,
          targetLanguage
        )
        if (fallback?.translated) {
          setTranslatedOutput(fallback.translated_text)
          setTranslationNote('')
          setActionStatus(
            `Translated (${sourceLanguage.toUpperCase()} → ${targetLanguage.toUpperCase()}) via ${fallback.method}.`
          )
          addHistoryItem({
            type: 'translation',
            text: originalMessage,
            translatedText: fallback.translated_text,
            language: targetLanguage,
          })
          return
        }
      }

      setTranslatedOutput('')
      setTranslationNote(res.note || 'Translation unavailable for custom text offline.')
      setActionStatus('Custom text outside verified phrasebook cannot be translated offline.')
      addHistoryItem({
        type: 'translation',
        text: originalMessage,
        translatedText: '',
        language: targetLanguage,
      })
    } catch (err) {
      const local = translateLocallyWithDirection(originalMessage, sourceLanguage, targetLanguage)
      if (local !== null) {
        setTranslatedOutput(local)
        setTranslationNote('')
        setActionStatus('Translated using offline verified phrasebook.')
      } else {
        const fallback = await translateViaBrowserFallback(
          originalMessage,
          sourceLanguage,
          targetLanguage
        )
        if (fallback?.translated) {
          setTranslatedOutput(fallback.translated_text)
          setTranslationNote('')
          setActionStatus(
            `Translated (${sourceLanguage.toUpperCase()} → ${targetLanguage.toUpperCase()}) via ${fallback.method}.`
          )
        } else {
          setActionStatus(err?.message || 'Translation service unreachable.')
        }
      }
    } finally {
      setIsTranslating(false)
    }
  }

  const handleAddToConversation = () => {
    if (!originalMessage.trim()) {
      setActionStatus('No sentence to add to conversation.')
      return
    }
    const item = {
      id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      original: originalMessage,
      translated: translatedOutput || originalMessage,
      fromLang: sourceLanguage,
      toLang: targetLanguage,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    setConversationItems((prev) => [item, ...prev])
    setActionStatus('Added sentence to conversation.')
  }

  const handleSendToCall = () => {
    if (!originalMessage.trim()) {
      setActionStatus('Nothing to send. Recognize or select a message first.')
      return
    }
    const latestEntry = recognizedEntries[recognizedEntries.length - 1] || null
    setPendingCallPayload({
      gestureKey: latestEntry?.gestureKey || null,
      gestureName: latestEntry?.gestureName || 'Message',
      text: originalMessage,
      sourceLanguage,
      translatedText: translatedOutput || originalMessage,
      targetLanguage,
      translations: latestEntry?.translations || null,
      confidence: latestEntry?.confidence ?? null,
      createdAt: new Date().toISOString(),
    })
    navigate(activeRoomId ? `/meeting?room=${encodeURIComponent(activeRoomId)}` : '/meeting')
  }

  const filteredGestures = useMemo(() => {
    if (activeCategory === 'All') return DEMO_GESTURES
    return DEMO_GESTURES.filter((g) => g.category === activeCategory)
  }, [activeCategory])

  const filteredQuickPhrases = useMemo(() => {
    const quickOnly = PHRASE_LIBRARY.filter((p) => !p.gestureKey)
    if (activeCategory === 'All') return quickOnly
    return quickOnly.filter((p) => p.category === activeCategory)
  }, [activeCategory])

  const confidencePercent =
    typeof detection.confidence === 'number' ? Math.round(detection.confidence * 100) : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Live Camera Gesture Recognition
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            15 tested 1-hand &amp; 2-hand MediaPipe landmark gestures + 6-category verified phrase
            library with live translation.
          </p>
        </div>

        <StatusBadge
          tone={
            wsStatus === 'connected'
              ? 'success'
              : wsStatus === 'connecting'
              ? 'warning'
              : wsStatus === 'error'
              ? 'danger'
              : 'neutral'
          }
        >
          {wsStatus === 'connected'
            ? detectorMode === 'browser_wasm'
              ? 'Browser WASM + Classifier Ready'
              : 'MediaPipe WS Connected'
            : wsStatus === 'connecting'
            ? 'Connecting Detector...'
            : wsStatus === 'error'
            ? detectorMode === 'browser_wasm'
              ? 'Browser WASM + REST Mode'
              : 'Detector WS Error'
            : detectorMode === 'browser_wasm'
            ? 'Browser WASM Ready'
            : 'Detector Idle'}
        </StatusBadge>
      </div>

      {cameraError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
          <div>
            <p className="font-semibold">Camera Access Issue</p>
            <p className="mt-0.5 text-rose-200/90">{cameraError}</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Webcam Preview + Landmark Overlay + Controls */}
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-[#0b162c] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-white">Webcam Feed (1 &amp; 2 Hands)</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-md shadow-cyan-500/20 transition hover:bg-cyan-400"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  Start Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/25"
                >
                  <CameraOff className="h-4 w-4" aria-hidden="true" />
                  Stop Camera
                </button>
              )}

              <button
                type="button"
                onClick={confirmManualGesture}
                disabled={!detection.gestureKey}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCircle className="h-4 w-4" aria-hidden="true" />
                Confirm Gesture
              </button>
            </div>
          </div>

          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-700/80 bg-[#040914]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-contain"
            />
            <canvas
              ref={overlayCanvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-contain"
            />

            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
                  <Hand className="h-7 w-7" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-slate-200">Webcam preview is paused</p>
                <p className="max-w-sm text-xs text-slate-400">
                  Click &ldquo;Start Camera&rdquo; above, or click any quick-select phrase below
                  without using the camera.
                </p>
              </div>
            )}

            {cameraActive && (
              <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
                <StatusBadge
                  tone={
                    !detection.handDetected
                      ? 'warning'
                      : detection.gestureKey
                      ? 'cyan'
                      : 'danger'
                  }
                >
                  {detection.handDetected
                    ? detection.gestureName
                      ? `${detection.gestureName} (${detection.handsCount}H${
                          detection.handedness ? ` • ${detection.handedness}` : ''
                        })`
                      : 'Gesture not recognized'
                    : 'No Hand Detected'}
                </StatusBadge>

                <div className="flex items-center gap-2">
                  {confidencePercent !== null && (
                    <span className="rounded-full border border-cyan-400/40 bg-[#060d1b]/85 px-3 py-1 font-mono text-xs font-semibold text-cyan-300">
                      Confidence: {confidencePercent}%
                    </span>
                  )}
                  {detection.processingMs > 0 && (
                    <span className="rounded-full border border-slate-700 bg-[#060d1b]/85 px-2.5 py-1 font-mono text-[11px] text-slate-300">
                      {detection.processingMs} ms
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#081123] p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Detection Status</span>
                {cooldownRemainingMs > 0 && (
                  <span className="font-mono text-amber-300">
                    Cooldown {(cooldownRemainingMs / 1000).toFixed(1)}s
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm font-medium text-white">{detection.statusMessage}</p>
              {detection.sentence && (
                <p className="mt-1 text-xs text-cyan-300">
                  {detection.category} • <strong>{detection.sentence}</strong>
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#081123] p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  Stability Filter ({stabilityProgress.count}/{stabilityProgress.threshold})
                </span>
                <span>{autoInsert ? 'Auto-Insert ON' : 'Manual Mode'}</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-150"
                  style={{
                    width: `${Math.round(
                      (stabilityProgress.count / stabilityProgress.threshold) * 100
                    )}%`,
                  }}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={autoInsert}
                    onChange={(e) => setAutoInsert(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Auto-insert stable gesture
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={appendMode}
                    onChange={(e) => setAppendMode(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Preserve sentences
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Recognized Message + Integrated From->To Translation */}
        <section className="flex flex-col justify-between space-y-4 rounded-2xl border border-cyan-500/25 bg-[#0b162c] p-5 lg:col-span-5">
          <div className="space-y-3.5">
            <div>
              <h2 className="text-xl font-bold text-white">Recognized Message</h2>
              <p className="text-xs text-slate-400">
                Displays original recognized sentence and live translation without restarting camera.
              </p>
            </div>

            {/* Dual From -> To Language Selectors */}
            <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-800 bg-[#081123] p-3">
              <div className="min-w-[130px] flex-1">
                <LanguageSelector
                  id="gesture-from-language"
                  label="From Language"
                  value={sourceLanguage}
                  onChange={(lang) => setSourceLanguage(lang)}
                />
              </div>

              <button
                type="button"
                onClick={handleSwapLanguages}
                aria-label="Swap Languages"
                title="Swap Languages"
                className="mb-0.5 inline-flex h-[38px] items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 text-cyan-200 transition hover:bg-cyan-500/25"
              >
                <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="min-w-[130px] flex-1">
                <LanguageSelector
                  id="gesture-to-language"
                  label="To Language"
                  value={targetLanguage}
                  onChange={(lang) => {
                    speaker.setVoiceLanguage(lang)
                    speaker.setSelectedVoiceURI('')
                    setTargetLanguage(lang)
                  }}
                />
              </div>
            </div>

            {/* Original Recognized Textbox */}
            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
                <span>Original ({sourceLanguage.toUpperCase()})</span>
                <button
                  type="button"
                  onClick={handleSpeakOriginal}
                  className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                >
                  <Volume2 className="h-3 w-3" />
                  Speak Original
                </button>
              </div>
              <textarea
                aria-label="Recognized Message"
                value={originalMessage}
                onChange={(e) => setManualTextOverride(e.target.value)}
                rows={3}
                placeholder="Show a hand gesture or click a quick phrase below..."
                className="w-full rounded-xl border border-slate-700 bg-[#060d1b] p-3.5 text-base font-medium leading-relaxed text-white placeholder:text-xs placeholder:font-normal placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
              />
            </div>

            {/* Live Translated Output Box */}
            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
                <span>Translated ({targetLanguage.toUpperCase()})</span>
                <select
                  aria-label="Speech voice selector"
                  value={speaker.selectedVoiceURI}
                  onChange={(e) => speaker.setSelectedVoiceURI(e.target.value)}
                  className="max-w-[195px] rounded border border-slate-700 bg-[#081123] px-2 py-0.5 text-[11px] text-slate-200"
                >
                  <option value="">
                    {speaker.matchingVoices.length > 0
                      ? `Auto (${speaker.matchingVoices[0].name})`
                      : 'Auto (Backend TTS Fallback)'}
                  </option>
                  <option value="backend_tts">Backend TTS Audio</option>
                  {speaker.allVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
              <div
                aria-label="Translated Gesture Message"
                aria-live="polite"
                className="min-h-[76px] rounded-xl border border-cyan-500/30 bg-[#060d1b] p-3.5 text-base font-semibold leading-relaxed text-cyan-200"
              >
                {translatedOutput || (
                  <span className="text-xs font-normal text-slate-500">
                    {translationNote || 'Translated sentence will appear here automatically...'}
                  </span>
                )}
              </div>
            </div>

            {/* Action Buttons: Clear, Backspace, Speak, Translate, Add to Conversation, Send */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleClearText}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear
              </button>

              <button
                type="button"
                onClick={handleBackspace}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Delete className="h-3.5 w-3.5" aria-hidden="true" />
                Backspace
              </button>

              <button
                type="button"
                onClick={handleSpeakTranslated}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Speak
              </button>

              <button
                type="button"
                onClick={handleTranslate}
                disabled={isTranslating}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-400/40 bg-indigo-500/15 px-3 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50"
              >
                <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                {isTranslating ? 'Translating...' : 'Translate'}
              </button>

              <button
                type="button"
                onClick={handleAddToConversation}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                Add to Log
              </button>

              <button
                type="button"
                onClick={handleSendToCall}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 shadow-md shadow-cyan-500/20 hover:bg-cyan-400"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Send
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="truncate">
                {speaker.status === 'speaking' || speaker.status === 'loading' || speaker.status === 'paused' || speaker.status === 'error'
                  ? speaker.statusMessage
                  : actionStatus || 'Ready for camera or quick phrase input.'}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                {speaker.status === 'speaking' && (
                  <button
                    type="button"
                    onClick={speaker.pause}
                    className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200"
                  >
                    <Pause className="h-3 w-3" /> Pause
                  </button>
                )}
                {speaker.status === 'paused' && (
                  <button
                    type="button"
                    onClick={speaker.resume}
                    className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200"
                  >
                    <Play className="h-3 w-3" /> Resume
                  </button>
                )}
                <button
                  type="button"
                  onClick={speaker.stop}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                  Stop Audio
                </button>
              </div>
            </div>
          </div>

          {conversationItems.length > 0 && (
            <div className="max-h-36 space-y-1.5 overflow-y-auto border-t border-slate-800 pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Conversation Buffer
              </p>
              {conversationItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-800 bg-[#081123] px-3 py-1.5 text-xs"
                >
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>
                      {item.fromLang.toUpperCase()} → {item.toLang.toUpperCase()}
                    </span>
                    <span>{item.timestamp}</span>
                  </div>
                  <p className="text-slate-200">{item.original}</p>
                  <p className="font-semibold text-cyan-300">{item.translated}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Category Filter + Supported Gestures & Quick-Select Phrase Library */}
      <section className="space-y-6 rounded-2xl border border-slate-800 bg-[#0b162c] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">
              Gesture Vocabulary &amp; Quick-Select Phrase Library
            </h2>
            <p className="text-xs text-slate-400">
              15 tested camera gestures (1-hand &amp; 2-hand) plus 50 quick-select phrases — click
              any item to insert without needing the camera.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Gesture categories">
            {['All', ...GESTURE_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeCategory === cat
                    ? 'bg-cyan-500 text-slate-950'
                    : 'border border-slate-700 bg-[#081123] text-slate-300 hover:border-cyan-400/50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Camera-Detected Gestures Section */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Hand className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-cyan-300">
              Supported Camera Gestures ({filteredGestures.length})
            </h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {filteredGestures.map((g) => {
              const isActive = detection.gestureKey === g.key
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() =>
                    insertPhraseEntry({
                      gestureKey: g.key,
                      gestureName: g.name,
                      translations: g.translations,
                      source: 'phrase',
                    })
                  }
                  className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                    isActive
                      ? 'border-cyan-400 bg-cyan-500/15 shadow-lg shadow-cyan-500/10'
                      : 'border-slate-800 bg-[#081123] hover:border-cyan-500/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xl" aria-hidden="true">
                        {g.emoji}
                      </span>
                      <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                        {g.handsRequired}-Hand
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-bold text-white">{g.name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{g.shortCue}</p>
                  </div>
                  <div className="mt-2.5 border-t border-slate-800 pt-2">
                    <p className="text-xs font-semibold text-cyan-300">
                      {g.translations[sourceLanguage]}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      → {g.translations[targetLanguage]}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Quick-Select Phrases Section */}
        <div className="space-y-3 border-t border-slate-800 pt-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-300" />
            <h3 className="text-sm font-bold uppercase tracking-wider text-indigo-300">
              Quick-Select Phrase Library ({filteredQuickPhrases.length})
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {filteredQuickPhrases.map((phrase) => (
              <button
                key={phrase.id}
                type="button"
                onClick={() =>
                  insertPhraseEntry({
                    gestureKey: null,
                    gestureName: phrase.category,
                    translations: { en: phrase.en, hi: phrase.hi, es: phrase.es },
                    source: 'phrase',
                  })
                }
                className="rounded-xl border border-slate-700/80 bg-[#081123] px-3 py-2 text-left text-xs transition hover:border-cyan-400/50 hover:bg-slate-800/80"
              >
                <span className="font-semibold text-white">{phrase[sourceLanguage]}</span>
                <span className="ml-1.5 text-cyan-300">→ {phrase[targetLanguage]}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
