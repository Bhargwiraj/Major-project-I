import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { API_BASE_URL, fetchHealth } from '../services/api'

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
      const isHostedBrowser =
        typeof window !== 'undefined' &&
        !['localhost', '127.0.0.1'].includes(window.location.hostname)
      const pointsToLocalhost =
        API_BASE_URL.includes('localhost') || API_BASE_URL.includes('127.0.0.1')

      let friendlyDetail = err?.message || 'Cannot reach FastAPI backend on port 8000'
      if (isHostedBrowser && pointsToLocalhost) {
        friendlyDetail =
          'Set VITE_API_BASE_URL to your Render backend URL in Vercel Environment Variables and redeploy.'
      } else if (isHostedBrowser) {
        friendlyDetail = `Connecting to ${API_BASE_URL} (Render free instances may take ~45s to wake up)...`
      }

      setBackendStatus({
        loading: false,
        online: false,
        mediapipeReady: false,
        backendTtsReady: false,
        translationProvider: 'none',
        detail: friendlyDetail,
        activeRooms: 0,
      })
      return false
    }
  }, [])

  useEffect(() => {
    refreshBackendHealth()
    const timer = setInterval(refreshBackendHealth, backendStatus.online ? 15000 : 5000)
    return () => clearInterval(timer)
  }, [backendStatus.online, refreshBackendHealth])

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
