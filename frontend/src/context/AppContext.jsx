import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { fetchHealth } from '../services/api'

const HISTORY_STORAGE_KEY = 'signbridge_comm_history_v1'
const LANGUAGE_STORAGE_KEY = 'signbridge_language_v1'
const SOURCE_LANG_STORAGE_KEY = 'signbridge_source_lang_v1'
const TARGET_LANG_STORAGE_KEY = 'signbridge_target_lang_v1'

const AppContext = createContext(null)

function loadInitialHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function loadStoredLang(key, fallback) {
  try {
    const saved = localStorage.getItem(key)
    if (saved === 'en' || saved === 'hi' || saved === 'es') return saved
  } catch {
    // ignore storage errors
  }
  return fallback
}

export function AppProvider({ children }) {
  const [selectedLanguage, setSelectedLanguageState] = useState(() =>
    loadStoredLang(LANGUAGE_STORAGE_KEY, 'en')
  )
  const [sourceLanguage, setSourceLanguageState] = useState(() =>
    loadStoredLang(SOURCE_LANG_STORAGE_KEY, 'en')
  )
  const [targetLanguage, setTargetLanguageState] = useState(() =>
    loadStoredLang(TARGET_LANG_STORAGE_KEY, 'hi')
  )
  const [history, setHistory] = useState(loadInitialHistory)
  const [backendStatus, setBackendStatus] = useState({
    loading: true,
    online: false,
    mediapipeReady: false,
    backendTtsReady: true,
    translationProvider: 'mymemory',
    detail: 'Checking backend...',
    activeRooms: 0,
  })
  const [activeRoomId, setActiveRoomId] = useState('')
  const [pendingCallPayload, setPendingCallPayload] = useState(null)

  const setSelectedLanguage = useCallback((lang) => {
    if (lang === 'en' || lang === 'hi' || lang === 'es') {
      setSelectedLanguageState(lang)
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
      } catch {
        // ignore
      }
    }
  }, [])

  const setSourceLanguage = useCallback((lang) => {
    if (lang === 'en' || lang === 'hi' || lang === 'es') {
      setSourceLanguageState(lang)
      try {
        localStorage.setItem(SOURCE_LANG_STORAGE_KEY, lang)
      } catch {
        // ignore
      }
    }
  }, [])

  const setTargetLanguage = useCallback((lang) => {
    if (lang === 'en' || lang === 'hi' || lang === 'es') {
      setTargetLanguageState(lang)
      try {
        localStorage.setItem(TARGET_LANG_STORAGE_KEY, lang)
      } catch {
        // ignore
      }
    }
  }, [])

  const addHistoryItem = useCallback((item) => {
    const entry = {
      id: item.id || `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: item.timestamp || new Date().toISOString(),
      type: item.type || 'gesture', // 'gesture' | 'translation' | 'speech' | 'call'
      gestureKey: item.gestureKey || null,
      gestureName: item.gestureName || null,
      text: item.text || '',
      translatedText: item.translatedText || '',
      language: item.language || 'en',
      confidence: item.confidence ?? null,
      roomId: item.roomId || null,
      participant: item.participant || null,
    }
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 200)
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  const clearHistory = useCallback(() => {
    setHistory([])
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY)
    } catch {
      // ignore
    }
  }, [])

  const refreshBackendHealth = useCallback(async () => {
    try {
      const data = await fetchHealth()
      setBackendStatus({
        loading: false,
        online: data.status === 'ok',
        mediapipeReady: Boolean(data.mediapipe_ready),
        backendTtsReady: Boolean(data.backend_tts_ready),
        translationProvider: data.translation_provider || 'none',
        detail: data.mediapipe_detail || 'Backend connected',
        activeRooms: data.active_rooms || 0,
      })
      return true
    } catch (err) {
      setBackendStatus({
        loading: false,
        online: false,
        mediapipeReady: false,
        backendTtsReady: false,
        translationProvider: 'none',
        detail: err?.message || 'Cannot reach FastAPI backend on port 8000',
        activeRooms: 0,
      })
      return false
    }
  }, [])

  useEffect(() => {
    refreshBackendHealth()
    const timer = setInterval(refreshBackendHealth, 15000)
    return () => clearInterval(timer)
  }, [refreshBackendHealth])

  return (
    <AppContext.Provider
      value={{
        selectedLanguage,
        setSelectedLanguage,
        sourceLanguage,
        setSourceLanguage,
        targetLanguage,
        setTargetLanguage,
        history,
        addHistoryItem,
        clearHistory,
        backendStatus,
        refreshBackendHealth,
        activeRoomId,
        setActiveRoomId,
        pendingCallPayload,
        setPendingCallPayload,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useAppContext() {
  const ctx = useContext(AppContext)
  if (!ctx) {
    throw new Error('useAppContext must be used within AppProvider')
  }
  return ctx
}
