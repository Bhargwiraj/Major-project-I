import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppProvider } from '../context/AppContext'
import { AppRoutes } from '../App'
import {
  DEMO_GESTURES,
  GESTURE_CATEGORIES,
  PHRASE_LIBRARY,
  translateLocallyWithDirection,
} from '../constants/gestures'

function renderAt(path) {
  return render(
    <AppProvider>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProvider>
  )
}

function createSpeechSynthesisMock(voices = []) {
  const synthState = {
    speaking: false,
    paused: false,
    pending: false,
    lastUtterance: null,
    speakCalls: [],
    pauseCalls: 0,
    resumeCalls: 0,
    cancelCalls: 0,
  }

  class MockUtterance {
    constructor(text) {
      this.text = text
      this.lang = 'en-US'
      this.rate = 1
      this.volume = 1
      this.voice = null
      this.onstart = null
      this.onend = null
      this.onpause = null
      this.onresume = null
      this.onerror = null
    }
  }

  const synthMock = {
    get speaking() {
      return synthState.speaking
    },
    get paused() {
      return synthState.paused
    },
    get pending() {
      return synthState.pending
    },
    getVoices: () => voices,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    speak: vi.fn((utt) => {
      synthState.lastUtterance = utt
      synthState.speakCalls.push({
        text: utt.text,
        lang: utt.lang,
        voiceName: utt.voice?.name || null,
        rate: utt.rate,
        volume: utt.volume,
      })
      synthState.speaking = true
      synthState.paused = false
      utt.onstart?.()
    }),
    pause: vi.fn(() => {
      synthState.paused = true
      synthState.lastUtterance?.onpause?.()
    }),
    resume: vi.fn(() => {
      if (synthState.paused) {
        synthState.paused = false
        synthState.lastUtterance?.onresume?.()
      }
    }),
    cancel: vi.fn(() => {
      synthState.cancelCalls += 1
      synthState.speaking = false
      synthState.paused = false
    }),
  }

  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    configurable: true,
    value: MockUtterance,
  })
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: synthMock,
  })
  return synthState
}

describe('SignBridge Voice Translator, Speaker & Gesture Integration', () => {
  let latestRecognitionInstance = null

  beforeEach(() => {
    localStorage.clear()
    latestRecognitionInstance = null

    class MockSpeechRecognition {
      constructor() {
        this.lang = 'en-US'
        this.continuous = false
        this.interimResults = false
        this.onstart = null
        this.onresult = null
        this.onerror = null
        this.onend = null
        latestRecognitionInstance = this
      }

      start() {
        this.onstart?.()
      }

      stop() {
        this.onend?.()
      }
    }

    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: MockSpeechRecognition,
    })

    // Mock HTML5 Audio for Backend TTS fallback tests
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-tts-audio')
    globalThis.URL.revokeObjectURL = vi.fn()
    globalThis.Audio = class MockAudio {
      constructor() {
        this.volume = 1
        this.playbackRate = 1
        this.paused = true
        this.onended = null
        this.onerror = null
      }
      async play() {
        this.paused = false
      }
      pause() {
        this.paused = true
      }
    }

    globalThis.fetch = vi.fn(async (url, opts) => {
      const u = String(url)
      if (u.includes('/api/health')) {
        return {
          ok: true,
          json: async () => ({
            status: 'ok',
            mediapipe_ready: true,
            backend_tts_ready: true,
            translation_provider: 'mymemory',
            mediapipe_detail: 'MediaPipe HandLandmarker ready (1 & 2 hands)',
            active_rooms: 0,
          }),
        }
      }
      if (u.includes('/api/tts')) {
        return {
          ok: true,
          blob: async () => new Blob(['fake-mp3'], { type: 'audio/mpeg' }),
        }
      }
      if (u.includes('/api/translate')) {
        const body = JSON.parse(opts?.body || '{}')
        const local = translateLocallyWithDirection(
          body.text,
          body.source_language === 'auto' ? null : body.source_language,
          body.target_language
        )
        if (local !== null) {
          return {
            ok: true,
            json: async () => ({
              original_text: body.text,
              translated_text: local,
              translated: true,
              source_language: body.source_language,
              target_language: body.target_language,
              method: 'verified_phrasebook',
              is_verified_phrase: true,
            }),
          }
        }
        // Simulate arbitrary sentence translations from backend provider
        const arbMap = {
          'I am testing arbitrary voice translation.|hi': 'मैं मनमाने वॉयस ट्रांसलेशन का परीक्षण कर रहा हूँ।',
          'I am testing arbitrary voice translation.|es': 'Estoy probando la traducción de voz arbitraria.',
          'आज मौसम बहुत अच्छा है।|en': 'The weather is very nice today.',
          'आज मौसम बहुत अच्छा है।|es': 'El clima está muy bueno hoy.',
          'El tren llega por la mañana.|en': 'The train arrives in the morning.',
          'El tren llega por la mañana.|hi': 'ट्रेन सुबह आती है।',
        }
        const key = `${body.text}|${body.target_language}`
        if (arbMap[key]) {
          return {
            ok: true,
            json: async () => ({
              original_text: body.text,
              translated_text: arbMap[key],
              translated: true,
              source_language: body.source_language,
              target_language: body.target_language,
              method: 'mymemory_api',
              is_verified_phrase: false,
            }),
          }
        }
        return {
          ok: true,
          json: async () => ({
            original_text: body.text,
            translated_text: '',
            translated: false,
            source_language: body.source_language,
            target_language: body.target_language,
            method: 'offline_unconfigured',
            is_verified_phrase: false,
            note: 'Translation service unavailable.',
          }),
        }
      }
      return { ok: true, json: async () => ({}) }
    })
  })

  it('renders all 7 routes cleanly and includes 15 gestures and 6 categories', async () => {
    expect(GESTURE_CATEGORIES).toHaveLength(6)
    expect(DEMO_GESTURES).toHaveLength(15)
    expect(PHRASE_LIBRARY.length).toBeGreaterThanOrEqual(60)

    const routes = [
      ['/', /Bridge Every Conversation/i],
      ['/dashboard', /SignBridge Dashboard/i],
      ['/recognize', /Live Camera Gesture Recognition/i],
      ['/translate', /Real-Time Voice Translator/i],
      ['/meeting', /One-to-One Video Meeting/i],
      ['/history', /Communication History/i],
      ['/about', /About SignBridge/i],
    ]

    for (const [path, headingRegex] of routes) {
      const { unmount } = renderAt(path)
      expect(
        await screen.findByRole('heading', { level: 1, name: headingRegex })
      ).toBeInTheDocument()
      unmount()
    }
  })

  it('runs Voice-to-Translation end-to-end across all 6 EN/HI/ES directions including arbitrary sentences', async () => {
    createSpeechSynthesisMock([{ name: 'Microsoft David', lang: 'en-US', voiceURI: 'david' }])
    renderAt('/translate')

    const fromSel = screen.getByLabelText('Speak In (Source Language)')
    const toSel = screen.getByLabelText('Translate Into (Target Language)')
    const sourceBox = screen.getByLabelText('Source text')
    const outBox = screen.getByLabelText('Translated text')

    const speakSample = async (srcLang, tgtLang, spokenText, expectedTranslation) => {
      fireEvent.click(screen.getByRole('button', { name: /Clear All/i }))
      fireEvent.change(fromSel, { target: { value: srcLang } })
      fireEvent.change(toSel, { target: { value: tgtLang } })
      fireEvent.click(screen.getByRole('button', { name: /Start Speaking/i }))
      expect(latestRecognitionInstance).not.toBeNull()
      act(() => {
        latestRecognitionInstance.onresult({
          resultIndex: 0,
          results: [{ isFinal: true, 0: { transcript: spokenText } }],
        })
      })
      expect(sourceBox.value).toBe(spokenText)
      await waitFor(() => expect(outBox.textContent).toContain(expectedTranslation))
      fireEvent.click(screen.getByRole('button', { name: /Stop Speaking/i }))
    }

    // 1. EN -> HI (arbitrary)
    await speakSample('en', 'hi', 'I am testing arbitrary voice translation.', 'मैं मनमाने वॉयस ट्रांसलेशन का परीक्षण कर रहा हूँ।')
    // 2. EN -> ES (arbitrary)
    await speakSample('en', 'es', 'I am testing arbitrary voice translation.', 'Estoy probando la traducción de voz arbitraria.')
    // 3. HI -> EN (arbitrary)
    await speakSample('hi', 'en', 'आज मौसम बहुत अच्छा है।', 'The weather is very nice today.')
    // 4. HI -> ES (arbitrary)
    await speakSample('hi', 'es', 'आज मौसम बहुत अच्छा है।', 'El clima está muy bueno hoy.')
    // 5. ES -> EN (arbitrary)
    await speakSample('es', 'en', 'El tren llega por la mañana.', 'The train arrives in the morning.')
    // 6. ES -> HI (arbitrary)
    await speakSample('es', 'hi', 'El tren llega por la mañana.', 'ट्रेन सुबह आती है।')

    // Swap Languages button test
    fireEvent.click(screen.getByRole('button', { name: /Swap Languages/i }))
    expect(fromSel.value).toBe('hi')
    expect(toSel.value).toBe('es')
  })

  it('tests Speaker module for EN/HI/ES, pause/resume/stop, volume/speed, and unavailable browser voices', async () => {
    // Browser only has English voice; Hindi & Spanish must cleanly trigger diagnostic + Backend TTS fallback!
    const synthState = createSpeechSynthesisMock([
      { name: 'Microsoft David', lang: 'en-US', voiceURI: 'david' },
    ])
    renderAt('/translate')

    const speakerBox = screen.getByLabelText('Speaker text input')
    const voiceLangSel = screen.getByLabelText('Select Voice Language')
    const speakBtn = screen.getByRole('button', { name: /^Speak$/i })
    const pauseBtn = screen.getByRole('button', { name: /^Pause$/i })
    const resumeBtn = screen.getByRole('button', { name: /^Resume$/i })
    const stopBtn = screen.getByRole('button', { name: /^Stop$/i })

    // Volume & speed controls
    fireEvent.change(screen.getByLabelText('Speaker volume'), { target: { value: '0.7' } })
    fireEvent.change(screen.getByLabelText('Speech speed'), { target: { value: '1.2' } })

    // 7. Speak English via Browser SpeechSynthesis + test Pause/Resume/Stop
    fireEvent.change(voiceLangSel, { target: { value: 'en' } })
    fireEvent.change(speakerBox, { target: { value: 'Hello, how are you?' } })
    fireEvent.click(speakBtn)

    await waitFor(() => expect(synthState.speakCalls.length).toBe(1))
    expect(synthState.speakCalls[0]).toMatchObject({
      text: 'Hello, how are you?',
      lang: 'en-US',
      voiceName: 'Microsoft David',
      volume: 0.7,
      rate: 1.2,
    })

    fireEvent.click(pauseBtn)
    expect(window.speechSynthesis.pause).toHaveBeenCalled()
    expect(await screen.findByText(/Status: PAUSED/i)).toBeInTheDocument()

    fireEvent.click(resumeBtn)
    expect(window.speechSynthesis.resume).toHaveBeenCalled()
    expect(await screen.findByText(/Status: SPEAKING/i)).toBeInTheDocument()

    fireEvent.click(stopBtn)
    expect(window.speechSynthesis.cancel).toHaveBeenCalled()
    expect(await screen.findByText(/Status: STOPPED/i)).toBeInTheDocument()

    // 8 & 13. Select Hindi -> browser lacks hi-IN voice -> shows unavailable notice & plays via Backend TTS
    fireEvent.change(voiceLangSel, { target: { value: 'hi' } })
    expect(await screen.findByText(/No native browser hi-IN voice detected/i)).toBeInTheDocument()
    fireEvent.change(speakerBox, { target: { value: 'नमस्ते, आप कैसे हैं?' } })
    fireEvent.click(speakBtn)
    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/tts'),
        expect.objectContaining({ method: 'POST' })
      )
    )

    // 9. Select Spanish -> plays via Backend TTS cleanly
    fireEvent.change(voiceLangSel, { target: { value: 'es' } })
    fireEvent.change(speakerBox, { target: { value: 'Hola, ¿cómo estás?' } })
    fireEvent.click(speakBtn)
    await waitFor(() =>
      expect(screen.getByText(/Speaking \(Spanish\) via Backend TTS/i)).toBeInTheDocument()
    )
  })

  it('handles microphone permission denial, empty input, and translation service errors cleanly', async () => {
    createSpeechSynthesisMock([])
    renderAt('/translate')

    // Microphone permission denied
    fireEvent.click(screen.getByRole('button', { name: /Start Speaking/i }))
    act(() => {
      latestRecognitionInstance.onerror({ error: 'not-allowed' })
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(/Microphone permission denied/i)

    // Empty input translation check
    fireEvent.click(screen.getByRole('button', { name: /Clear All/i }))
    expect(screen.getByRole('button', { name: /^Translate$/i })).toBeDisabled()

    // Unconfigured / error translation does NOT copy source text into output box
    const sourceBox = screen.getByLabelText('Source text')
    const outBox = screen.getByLabelText('Translated text')
    fireEvent.change(sourceBox, { target: { value: 'Untranslatable unique string xyz' } })
    fireEvent.click(screen.getByRole('button', { name: /^Translate$/i }))
    await waitFor(() =>
      expect(outBox.textContent).toMatch(/Translation service unavailable/i)
    )
    expect(outBox.textContent).not.toContain('Untranslatable unique string xyz')
  })

  it('preserves Gesture Recognition quick phrases, Backspace, Clear, and From->To translation', async () => {
    createSpeechSynthesisMock([{ name: 'Microsoft David', lang: 'en-US', voiceURI: 'david' }])
    renderAt('/recognize')
    const textbox = screen.getByLabelText('Recognized Message')
    const translatedBox = screen.getByLabelText('Translated Gesture Message')

    fireEvent.click(screen.getByRole('button', { name: /Good morning\./i }))
    expect(textbox.value).toBe('Good morning.')
    expect(translatedBox.textContent).toContain('सुप्रभात।')

    fireEvent.change(screen.getByLabelText('To Language'), { target: { value: 'es' } })
    expect(translatedBox.textContent).toContain('Buenos días.')

    fireEvent.click(screen.getByRole('button', { name: /^Backspace$/i }))
    expect(textbox.value).toBe('')
  })

  it('activates Browser MediaPipe WASM mode when backend mediapipe_ready is false', async () => {
    createSpeechSynthesisMock([{ name: 'Microsoft David', lang: 'en-US', voiceURI: 'david' }])
    const origFetch = globalThis.fetch
    globalThis.fetch = vi.fn(async (url, opts) => {
      if (String(url).includes('/api/health')) {
        return {
          ok: true,
          json: async () => ({
            status: 'ok',
            mediapipe_ready: false,
            backend_tts_ready: true,
            translation_provider: 'auto',
            mediapipe_detail: 'Failed to initialize MediaPipe HandLandmarker: libGLESv2.so.2',
            active_rooms: 0,
          }),
        }
      }
      return origFetch(url, opts)
    })

    renderAt('/recognize')
    expect(await screen.findByText(/Browser WASM Ready/i)).toBeInTheDocument()
  })

  it('clears untouched demo Hello! when Start Speaking is clicked and recovers from backend HTTP 302 via browser fallback', async () => {
    createSpeechSynthesisMock([{ name: 'Microsoft David', lang: 'en-US', voiceURI: 'david' }])
    const origFetch = globalThis.fetch
    globalThis.fetch = vi.fn(async (url, opts) => {
      const u = String(url)
      if (u.includes('/api/translate')) {
        const body = JSON.parse(opts?.body || '{}')
        if (body.text.includes('know about')) {
          return {
            ok: true,
            json: async () => ({
              original_text: body.text,
              translated_text: '',
              translated: false,
              source_language: 'en',
              target_language: 'hi',
              method: 'external_error',
              is_verified_phrase: false,
              note: 'Translation provider returned HTTP 302.',
            }),
          }
        }
      }
      if (u.includes('translate.googleapis.com/translate_a/single')) {
        return {
          ok: true,
          json: async () => [
            [['नमस्ते मैं इसके बारे में जानना चाहता हूँ', 'hello this is I want to know about']],
          ],
        }
      }
      return origFetch(url, opts)
    })

    renderAt('/translate')
    const sourceBox = screen.getByLabelText('Source text')
    const outBox = screen.getByLabelText('Translated text')

    // Default demo starts as 'Hello!'
    expect(sourceBox.value).toBe('Hello!')

    // Clicking Start Speaking without Clear All must replace untouched default 'Hello!'
    fireEvent.click(screen.getByRole('button', { name: /Start Speaking/i }))
    expect(sourceBox.value).toBe('')

    act(() => {
      latestRecognitionInstance.onresult({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: 'hello this is I want to know about' } }],
      })
    })

    expect(sourceBox.value).toBe('hello this is I want to know about')
    await waitFor(() =>
      expect(outBox.textContent).toContain('नमस्ते मैं इसके बारे में जानना चाहता हूँ')
    )
    expect(outBox.textContent).not.toContain('HTTP 302')
  })
})
