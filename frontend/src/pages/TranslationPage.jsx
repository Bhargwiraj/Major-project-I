import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Languages,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react'
import {
  DEMO_GESTURES,
  GESTURE_CATEGORIES,
  PHRASE_LIBRARY,
  translateLocallyWithDirection,
} from '../constants/gestures'
import { getLanguageMeta } from '../constants/languages'
import { useAppContext } from '../context/AppContext'
import { useSpeaker } from '../hooks/useSpeaker'
import { useSpeechToText } from '../hooks/useSpeechToText'
import { translateSentence, translateViaBrowserFallback } from '../services/api'
import LanguageSelector from '../components/LanguageSelector'
import StatusBadge from '../components/StatusBadge'

export default function TranslationPage() {
  const {
    sourceLanguage,
    setSourceLanguage,
    targetLanguage,
    setTargetLanguage,
    backendStatus,
    addHistoryItem,
  } = useAppContext()

  // Allow 'auto' in Speak In while keeping global gesture sourceLanguage explicit ('en'|'hi'|'es')
  const [speakInLanguage, setSpeakInLanguage] = useState(sourceLanguage || 'en')
  const [inputText, setInputText] = useState('Hello!')
  const [translatedText, setTranslatedText] = useState('नमस्ते!')
  const [speakerText, setSpeakerText] = useState('नमस्ते!')
  const [translationMeta, setTranslationMeta] = useState({
    method: 'verified_phrasebook',
    isVerified: true,
    translated: true,
    detectedSource: 'en',
    note: '',
  })
  const [workflowStatus, setWorkflowStatus] = useState('Ready to speak, type, translate, and listen.')
  const [activeCategory, setActiveCategory] = useState('All')
  const [isLoading, setIsLoading] = useState(false)
  const [copiedSource, setCopiedSource] = useState(false)
  const [copiedTarget, setCopiedTarget] = useState(false)
  const [autoSpeakAfterTranslate, setAutoSpeakAfterTranslate] = useState(false)

  const backendTtsReady = backendStatus.online ? backendStatus.backendTtsReady !== false : true
  const speaker = useSpeaker({
    initialLanguage: targetLanguage,
    backendTtsEnabled: backendTtsReady,
  })

  const speakInRef = useRef(speakInLanguage)
  const targetLangRef = useRef(targetLanguage)
  const autoSpeakRef = useRef(autoSpeakAfterTranslate)
  const inputTextRef = useRef(inputText)
  const isDefaultDemoRef = useRef(true)
  const translateSeqRef = useRef(0)

  useEffect(() => {
    speakInRef.current = speakInLanguage
  }, [speakInLanguage])

  useEffect(() => {
    targetLangRef.current = targetLanguage
  }, [targetLanguage])

  useEffect(() => {
    autoSpeakRef.current = autoSpeakAfterTranslate
  }, [autoSpeakAfterTranslate])

  useEffect(() => {
    inputTextRef.current = inputText
  }, [inputText])

  const runTranslate = useCallback(
    async (textToTranslate, fromLang, toLang, { autoPlay = false } = {}) => {
      const trimmed = (textToTranslate || '').trim()
      if (!trimmed) {
        setTranslatedText('')
        setTranslationMeta(null)
        setWorkflowStatus('Enter or speak text before translating.')
        return null
      }

      if (fromLang !== 'auto' && fromLang === toLang) {
        setTranslatedText(trimmed)
        setSpeakerText(trimmed)
        speaker.setVoiceLanguage(toLang)
        setTranslationMeta({
          method: 'same_language',
          isVerified: true,
          translated: true,
          detectedSource: fromLang,
          note: 'Source and target languages are the same. Select a different target language or click Swap.',
        })
        setWorkflowStatus('Source and target languages are identical.')
        return trimmed
      }

      const seq = ++translateSeqRef.current
      setIsLoading(true)
      setWorkflowStatus('Translating...')
      const applyTranslatedSuccess = async (translatedOut, method, isVerified, detectedSrc, note = '') => {
        setTranslatedText(translatedOut)
        setSpeakerText(translatedOut)
        speaker.setVoiceLanguage(toLang)
        setTranslationMeta({
          method,
          isVerified,
          translated: true,
          detectedSource: detectedSrc || fromLang,
          note,
        })
        setWorkflowStatus('Translation completed.')
        addHistoryItem({
          type: 'translation',
          text: trimmed,
          translatedText: translatedOut,
          language: toLang,
        })
        if (autoPlay || autoSpeakRef.current) {
          await speaker.speak(translatedOut, toLang)
        }
        return translatedOut
      }

      try {
        const res = await translateSentence(trimmed, toLang, fromLang)
        if (seq !== translateSeqRef.current) return null
        if (res.translated) {
          return await applyTranslatedSuccess(
            res.translated_text,
            res.method,
            res.is_verified_phrase,
            res.source_language,
            res.note || ''
          )
        }

        // If cloud backend external translator hit HTTP 302/429, retry from browser IP
        if (res.method !== 'offline_unconfigured') {
          const browserFallback = await translateViaBrowserFallback(trimmed, fromLang, toLang)
          if (seq !== translateSeqRef.current) return null
          if (browserFallback?.translated) {
            return await applyTranslatedSuccess(
              browserFallback.translated_text,
              browserFallback.method,
              false,
              browserFallback.source_language
            )
          }
        }

        // Translation provider disabled or unreachable
        setTranslatedText('')
        setTranslationMeta({
          method: res.method,
          isVerified: false,
          translated: false,
          detectedSource: res.source_language || fromLang,
          note: res.note || 'Translation service unavailable.',
        })
        setWorkflowStatus('Translation service unavailable.')
        return null
      } catch (err) {
        if (seq !== translateSeqRef.current) return null
        const local =
          fromLang === 'auto'
            ? translateLocallyWithDirection(trimmed, null, toLang)
            : translateLocallyWithDirection(trimmed, fromLang, toLang)
        if (local !== null) {
          return await applyTranslatedSuccess(local, 'offline_verified_dictionary', true, fromLang)
        }

        const browserFallback = await translateViaBrowserFallback(trimmed, fromLang, toLang)
        if (seq !== translateSeqRef.current) return null
        if (browserFallback?.translated) {
          return await applyTranslatedSuccess(
            browserFallback.translated_text,
            browserFallback.method,
            false,
            browserFallback.source_language
          )
        }

        setTranslatedText('')
        setTranslationMeta({
          method: 'network_error',
          isVerified: false,
          translated: false,
          note:
            err?.message ||
            'Translation service unavailable. Ensure FastAPI backend is running on :8000.',
        })
        setWorkflowStatus('Translation service unavailable.')
        return null
      } finally {
        if (seq === translateSeqRef.current) {
          setIsLoading(false)
        }
      }
    },
    [addHistoryItem, speaker]
  )

  const handleVoiceRecognized = useCallback(
    (spokenChunk) => {
      const clean = (spokenChunk || '').trim()
      if (!clean) return
      isDefaultDemoRef.current = false
      setWorkflowStatus('Speech recognized.')
      const prev = inputTextRef.current
      const nextComplete = prev ? `${prev.trim()} ${clean}` : clean
      inputTextRef.current = nextComplete
      setInputText(nextComplete)
      addHistoryItem({
        type: 'speech',
        text: clean,
        translatedText: clean,
        language: speakInRef.current === 'auto' ? 'en' : speakInRef.current,
      })
      void runTranslate(nextComplete, speakInRef.current, targetLangRef.current, {
        autoPlay: autoSpeakRef.current,
      })
    },
    [addHistoryItem, runTranslate]
  )

  const stt = useSpeechToText({
    language: speakInLanguage,
    onFinalCaption: handleVoiceRecognized,
  })

  const handleStartSpeaking = () => {
    if (isDefaultDemoRef.current && inputTextRef.current.trim() === 'Hello!') {
      isDefaultDemoRef.current = false
      inputTextRef.current = ''
      setInputText('')
      setTranslatedText('')
    } else {
      isDefaultDemoRef.current = false
    }
    stt.startListening()
  }

  // Sync voice status messages into workflow banner
  useEffect(() => {
    if (stt.isListening) {
      setWorkflowStatus('Listening...')
    } else if (stt.error) {
      setWorkflowStatus(stt.statusLabel || stt.error)
    }
  }, [stt.error, stt.isListening, stt.statusLabel])

  // Re-translate automatically when From or To dropdown changes
  useEffect(() => {
    const trimmed = inputText.trim()
    if (!trimmed) return
    void runTranslate(trimmed, speakInLanguage, targetLanguage)
  }, [speakInLanguage, targetLanguage]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSourceLanguageChange = (newLang) => {
    setSpeakInLanguage(newLang)
    if (newLang === 'en' || newLang === 'hi' || newLang === 'es') {
      setSourceLanguage(newLang)
    }
  }

  const handleSwapLanguages = () => {
    const resolvedFrom =
      speakInLanguage === 'auto'
        ? translationMeta?.detectedSource && translationMeta.detectedSource !== 'auto'
          ? translationMeta.detectedSource
          : 'en'
        : speakInLanguage
    const prevTo = targetLanguage
    const prevTranslated = translatedText

    setSpeakInLanguage(prevTo)
    setSourceLanguage(prevTo)
    setTargetLanguage(resolvedFrom)
    speaker.setVoiceLanguage(resolvedFrom)
    speaker.setSelectedVoiceURI('')

    if (prevTranslated && translationMeta?.translated) {
      setInputText(prevTranslated)
    }
  }

  const handleClearSource = () => {
    translateSeqRef.current += 1
    isDefaultDemoRef.current = false
    setIsLoading(false)
    setInputText('')
    stt.resetTranscript()
    setWorkflowStatus('Cleared original text.')
  }

  const handleClearAll = () => {
    translateSeqRef.current += 1
    isDefaultDemoRef.current = false
    setIsLoading(false)
    stt.stopListening()
    stt.resetTranscript()
    speaker.stop()
    setInputText('')
    setTranslatedText('')
    setSpeakerText('')
    setTranslationMeta(null)
    setWorkflowStatus('Cleared all text and reset voice session.')
  }

  const handleRerecord = () => {
    isDefaultDemoRef.current = false
    stt.stopListening()
    stt.resetTranscript()
    setInputText('')
    setTranslatedText('')
    setTranslationMeta(null)
    stt.startListening()
  }

  const handleCopy = async (value, which) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      if (which === 'source') {
        setCopiedSource(true)
        setTimeout(() => setCopiedSource(false), 1600)
      } else {
        setCopiedTarget(true)
        setTimeout(() => setCopiedTarget(false), 1600)
      }
    } catch {
      setWorkflowStatus('Clipboard copy unavailable in this browser context.')
    }
  }

  const handleSpeakTranslated = async () => {
    if (!translatedText.trim()) {
      setWorkflowStatus('No translated text available to speak.')
      return
    }
    setSpeakerText(translatedText)
    await speaker.speak(translatedText, targetLanguage)
  }

  const handleQuickPhrase = (phraseObj) => {
    isDefaultDemoRef.current = false
    const srcLang = speakInLanguage === 'auto' ? 'en' : speakInLanguage
    const srcText = phraseObj[srcLang]
    setInputText(srcText)
    void runTranslate(srcText, speakInLanguage, targetLanguage)
  }

  const filteredPhrases = useMemo(() => {
    if (activeCategory === 'All') return PHRASE_LIBRARY
    return PHRASE_LIBRARY.filter((p) => p.category === activeCategory)
  }, [activeCategory])

  const targetMeta = getLanguageMeta(targetLanguage)
  const speakerLangMeta = getLanguageMeta(speaker.voiceLanguage)

  return (
    <div className="space-y-6 pb-8">
      {/* Header + Live Workflow Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Real-Time Voice Translator &amp; Speaker Studio
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Speak any sentence in English, Hindi, or Spanish → Translate 6 ways → Speak aloud with
            full playback controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <StatusBadge
            tone={
              stt.isListening
                ? 'danger'
                : speaker.status === 'speaking'
                ? 'success'
                : isLoading
                ? 'cyan'
                : 'neutral'
            }
          >
            {speaker.status === 'speaking' ? 'Speaking...' : workflowStatus}
          </StatusBadge>
          <button
            type="button"
            onClick={handleClearAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear All
          </button>
        </div>
      </div>

      {/* Main Two-Panel Voice Translator + Central Swap Button */}
      <div className="grid items-stretch gap-4 lg:grid-cols-11">
        {/* LEFT PANEL: Speak In + Mic Controls + Original Text */}
        <section className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-800 bg-[#0b162c] p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-[190px] flex-1">
                <LanguageSelector
                  id="from-language-select"
                  label="Speak In (Source Language)"
                  includeAutoDetect
                  value={speakInLanguage}
                  onChange={handleSourceLanguageChange}
                />
              </div>

              {stt.isListening && (
                <span className="inline-flex items-center gap-2 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-300">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
                  Listening...
                </span>
              )}
            </div>

            {speakInLanguage === 'auto' && (
              <p className="rounded-lg border border-cyan-500/20 bg-cyan-950/20 px-3 py-2 text-[11px] text-cyan-200">
                Auto Detect identifies English, Hindi, and Spanish for typed/pasted text. Microphone
                speech recognition listens in English (en-US) when Auto Detect is selected — pick
                Hindi or Spanish above to dictate in that language.
              </p>
            )}

            {/* Microphone & Recording Controls */}
            <div className="flex flex-wrap gap-2">
              {!stt.isListening ? (
                <button
                  type="button"
                  onClick={handleStartSpeaking}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-md shadow-cyan-500/20 transition hover:bg-cyan-400"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Start Speaking
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stt.stopListening}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/50 bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500"
                >
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  Stop Speaking
                </button>
              )}

              <button
                type="button"
                onClick={handleRerecord}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Re-record
              </button>
            </div>

            {stt.interimTranscript && (
              <div className="rounded-xl border border-cyan-500/30 bg-[#081123] px-3 py-2 text-xs text-cyan-300">
                Live speech ({stt.effectiveLangCode.toUpperCase()}):{' '}
                <span className="italic">{stt.interimTranscript}</span>
              </div>
            )}

            {(!stt.supported || stt.error) && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-950/30 p-3 text-xs text-amber-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <span>
                  {stt.error ||
                    'Speech recognition unavailable in this browser. Use Google Chrome or Microsoft Edge, or type text below.'}
                </span>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
                <span>
                  Original Text ({speakInLanguage.toUpperCase()}
                  {translationMeta?.detectedSource && speakInLanguage === 'auto'
                    ? ` → detected ${translationMeta.detectedSource.toUpperCase()}`
                    : ''}
                  )
                </span>
              </div>
              <textarea
                aria-label="Source text"
                value={inputText}
                onChange={(e) => {
                  isDefaultDemoRef.current = false
                  setInputText(e.target.value)
                }}
                rows={5}
                placeholder="Speak via microphone or type any English, Hindi, or Spanish sentence..."
                className="w-full rounded-xl border border-slate-700 bg-[#060d1b] p-4 text-base text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleCopy(inputText, 'source')}
                disabled={!inputText}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              >
                {copiedSource ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedSource ? 'Copied Original!' : 'Copy Original Text'}
              </button>

              <button
                type="button"
                onClick={handleClearSource}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>

            <button
              type="button"
              onClick={() => runTranslate(inputText, speakInLanguage, targetLanguage)}
              disabled={isLoading || !inputText.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-40"
            >
              <Languages className="h-3.5 w-3.5" />
              {isLoading ? 'Translating...' : 'Translate'}
            </button>
          </div>
        </section>

        {/* CENTRAL SWAP LANGUAGES COLUMN */}
        <div className="flex flex-col items-center justify-center gap-2 lg:col-span-1">
          <button
            type="button"
            onClick={handleSwapLanguages}
            aria-label="Swap Languages"
            title="Swap Languages"
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-cyan-400/40 bg-[#0b162c] p-3.5 text-xs font-semibold text-cyan-300 shadow-lg transition hover:border-cyan-300 hover:bg-cyan-500/15"
          >
            <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
            <span className="lg:hidden">Swap Languages</span>
          </button>
        </div>

        {/* RIGHT PANEL: Translate Into + Translated Output + Speak Translated Text */}
        <section className="flex flex-col justify-between space-y-4 rounded-2xl border border-cyan-500/30 bg-[#0b162c] p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-[190px] flex-1">
                <LanguageSelector
                  id="to-language-select"
                  label="Translate Into (Target Language)"
                  value={targetLanguage}
                  onChange={(lang) => {
                    setTargetLanguage(lang)
                    speaker.setVoiceLanguage(lang)
                    speaker.setSelectedVoiceURI('')
                  }}
                />
              </div>

              {translationMeta && (
                <StatusBadge
                  tone={
                    !translationMeta.translated
                      ? 'danger'
                      : translationMeta.isVerified
                      ? 'success'
                      : 'cyan'
                  }
                >
                  {!translationMeta.translated
                    ? 'Translation Unavailable'
                    : translationMeta.isVerified
                    ? 'Verified Phrase'
                    : translationMeta.method === 'mymemory_api'
                    ? 'Live Translation API'
                    : 'Translated'}
                </StatusBadge>
              )}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={autoSpeakAfterTranslate}
                onChange={(e) => setAutoSpeakAfterTranslate(e.target.checked)}
                className="accent-cyan-400"
              />
              Automatically speak translated sentence after voice input
            </label>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
                <span>Translated Text ({targetMeta.label})</span>
                {!speaker.targetVoiceAvailable && (
                  <span className="text-amber-300">
                    Browser {targetMeta.speechLang} voice unavailable —{' '}
                    {backendTtsReady ? 'Backend TTS ready' : 'use fallback voice'}
                  </span>
                )}
              </div>
              <div
                aria-label="Translated text"
                aria-live="polite"
                className="min-h-[156px] rounded-xl border border-slate-700 bg-[#060d1b] p-4 text-xl font-semibold leading-relaxed text-cyan-200"
              >
                {translatedText || (
                  <span className="text-sm font-normal text-slate-400">
                    {translationMeta?.note || 'Translated sentence will appear here...'}
                  </span>
                )}
              </div>
            </div>

            {translationMeta?.note && translatedText && (
              <p className="text-xs text-amber-300">{translationMeta.note}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleCopy(translatedText, 'target')}
              disabled={!translatedText}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            >
              {copiedTarget ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedTarget ? 'Copied!' : 'Copy Translated Text'}
            </button>

            <button
              type="button"
              onClick={handleSpeakTranslated}
              disabled={!translatedText}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-4 py-2.5 text-xs font-bold text-cyan-100 transition hover:bg-cyan-500/30 disabled:opacity-40"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Speak Translated Text
            </button>

            <button
              type="button"
              onClick={handleSpeakTranslated}
              disabled={!translatedText}
              aria-label="Play Translation"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Play Translation
            </button>
          </div>
        </section>
      </div>

      {/* DEDICATED SPEAKER / TEXT-TO-SPEECH MODULE (FIXED & FULL-FEATURED) */}
      <section className="space-y-4 rounded-2xl border border-cyan-500/25 bg-[#0b162c] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Volume2 className="h-5 w-5 text-cyan-400" aria-hidden="true" />
              Speaker / Text-to-Speech Module
            </h2>
            <p className="text-xs text-slate-400">
              Speak any typed or translated English, Hindi, or Spanish sentence with full Pause,
              Resume, Stop, Volume, Speed, and Voice Selection controls.
            </p>
          </div>
          <StatusBadge
            tone={
              speaker.status === 'speaking'
                ? 'success'
                : speaker.status === 'paused'
                ? 'warning'
                : speaker.status === 'error'
                ? 'danger'
                : 'cyan'
            }
          >
            Status: {speaker.status.toUpperCase()}
          </StatusBadge>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          {/* Speaker Text Input */}
          <div className="space-y-2 lg:col-span-5">
            <label
              htmlFor="speaker-text-input"
              className="block text-xs font-medium uppercase tracking-wider text-slate-400"
            >
              Speaker Text Input
            </label>
            <textarea
              id="speaker-text-input"
              aria-label="Speaker text input"
              value={speakerText}
              onChange={(e) => setSpeakerText(e.target.value)}
              rows={3}
              placeholder="Enter any English, Hindi, or Spanish text to speak aloud..."
              className="w-full rounded-xl border border-slate-700 bg-[#060d1b] p-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'EN Sample', lang: 'en', txt: 'Hello, how are you?' },
                { label: 'HI Sample', lang: 'hi', txt: 'नमस्ते, आप कैसे हैं?' },
                { label: 'ES Sample', lang: 'es', txt: 'Hola, ¿cómo estás?' },
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setSpeakerText(s.txt)
                    speaker.setVoiceLanguage(s.lang)
                    speaker.setSelectedVoiceURI('')
                  }}
                  className="rounded-lg border border-slate-700 bg-[#081123] px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Voice Language, Voice Selection, Volume & Speed */}
          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
            <div>
              <LanguageSelector
                id="speaker-voice-language"
                label="Select Voice Language"
                value={speaker.voiceLanguage}
                onChange={(lang) => {
                  speaker.setVoiceLanguage(lang)
                  speaker.setSelectedVoiceURI('')
                }}
              />
            </div>

            <div>
              <label
                htmlFor="speaker-voice-select"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
              >
                Select Available Voice
              </label>
              <select
                id="speaker-voice-select"
                aria-label="Select available voice"
                value={speaker.selectedVoiceURI}
                onChange={(e) => speaker.setSelectedVoiceURI(e.target.value)}
                className="w-full rounded-lg border border-cyan-500/30 bg-[#081123] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="">
                  {speaker.matchingVoices.length > 0
                    ? `Auto Browser (${speaker.matchingVoices[0].name})`
                    : backendTtsReady
                    ? `Auto Backend TTS (${speakerLangMeta.label})`
                    : `Target language voice unavailable`}
                </option>
                {backendTtsReady && (
                  <option value="backend_tts">
                    Backend TTS Fallback ({speakerLangMeta.label} Audio)
                  </option>
                )}
                {speaker.matchingVoices.length > 0 && (
                  <optgroup label={`${speakerLangMeta.label} Browser Voices`}>
                    {speaker.matchingVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </optgroup>
                )}
                {speaker.allVoices.length > 0 && (
                  <optgroup label="All Installed Browser Voices">
                    {speaker.allVoices.map((v) => (
                      <option key={`all-${v.voiceURI}`} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="speaker-volume-range"
                className="mb-1 block text-xs text-slate-400"
              >
                Volume: {Math.round(speaker.volume * 100)}%
              </label>
              <input
                id="speaker-volume-range"
                aria-label="Speaker volume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={speaker.volume}
                onChange={(e) => speaker.setVolume(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <label
                htmlFor="speaker-speed-range"
                className="mb-1 block text-xs text-slate-400"
              >
                Speech Speed: {speaker.rate.toFixed(2)}x
              </label>
              <input
                id="speaker-speed-range"
                aria-label="Speech speed"
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                value={speaker.rate}
                onChange={(e) => speaker.setRate(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            {/* Playback Buttons: Speak, Pause, Resume, Stop */}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button
                type="button"
                onClick={() => speaker.speak(speakerText, speaker.voiceLanguage)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Speak
              </button>
              <button
                type="button"
                onClick={speaker.pause}
                disabled={speaker.status !== 'speaking'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </button>
              <button
                type="button"
                onClick={speaker.resume}
                disabled={speaker.status !== 'paused'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Resume
              </button>
              <button
                type="button"
                onClick={speaker.stop}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Stop
              </button>
            </div>
          </div>
        </div>

        {/* Clear Diagnostic Status Message */}
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#081123] px-4 py-2.5 text-xs"
        >
          <span className="text-slate-200">{speaker.statusMessage}</span>
          {!speaker.targetVoiceAvailable && (
            <span className="text-amber-300">
              No native browser {speakerLangMeta.speechLang} voice detected ({speaker.allVoices.length}{' '}
              total browser voices loaded).{' '}
              {backendTtsReady
                ? 'Backend TTS audio fallback is active automatically.'
                : 'Select an alternative browser voice above or enable Backend TTS in .env.'}
            </span>
          )}
        </div>
      </section>

      {/* Verified 65-Phrase Library */}
      <section className="space-y-4 rounded-2xl border border-slate-800 bg-[#0b162c] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">
              Offline Verified 65-Phrase Library (Demo &amp; Quick Phrases)
            </h2>
            <p className="text-xs text-slate-400">
              Click any phrase to populate Original Text and translate into {targetMeta.label}.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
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

        <div className="flex flex-wrap gap-2">
          {filteredPhrases.map((p) => {
            const labelLang = speakInLanguage === 'auto' ? 'en' : speakInLanguage
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleQuickPhrase(p)}
                className="rounded-xl border border-slate-700 bg-[#081123] px-3 py-1.5 text-xs text-slate-200 transition hover:border-cyan-400/60 hover:text-cyan-200"
              >
                {p[labelLang]}
              </button>
            )
          })}
        </div>

        <div className="overflow-x-auto pt-3">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-3 pr-4">Category</th>
                <th className="py-3 pr-4">English</th>
                <th className="py-3 pr-4">Hindi</th>
                <th className="py-3 pr-4">Spanish</th>
                <th className="py-3">Input Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredPhrases.map((item) => {
                const gestureMeta = item.gestureKey
                  ? DEMO_GESTURES.find((g) => g.key === item.gestureKey)
                  : null
                return (
                  <tr key={item.id} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-4 text-xs text-slate-400">{item.category}</td>
                    <td className="py-2.5 pr-4 text-slate-200">{item.en}</td>
                    <td className="py-2.5 pr-4 text-cyan-200">{item.hi}</td>
                    <td className="py-2.5 pr-4 text-sky-200">{item.es}</td>
                    <td className="py-2.5">
                      {gestureMeta ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-xs text-cyan-300">
                          <CheckCircle2 className="h-3 w-3" />
                          {gestureMeta.name} ({gestureMeta.handsRequired}H)
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Quick Phrase</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
