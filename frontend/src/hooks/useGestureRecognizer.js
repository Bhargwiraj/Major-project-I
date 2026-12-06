import { useCallback, useEffect, useRef, useState } from 'react'
import { HAND_CONNECTIONS } from '../constants/gestures'
import { getGestureWebSocketUrl } from '../services/api'

const DEFAULT_STABILITY_FRAMES = 4
const DEFAULT_COOLDOWN_MS = 2500

export function useGestureRecognizer({
  language = 'en',
  autoInsert = true,
  stabilityThreshold = DEFAULT_STABILITY_FRAMES,
  cooldownMs = DEFAULT_COOLDOWN_MS,
  onGestureConfirmed,
  externalStream = null,
  enabled = true,
} = {}) {
  const videoRef = useRef(null)
  const overlayCanvasRef = useRef(null)
  const captureCanvasRef = useRef(null)
  const streamRef = useRef(null)
  const wsRef = useRef(null)
  const timerRef = useRef(null)
  const inFlightRef = useRef(false)
  const lastSentAtRef = useRef(0)
  const frameIdRef = useRef(0)

  // Mutable state refs for deterministic stability + cooldown loop
  const languageRef = useRef(language)
  const autoInsertRef = useRef(autoInsert)
  const onConfirmedRef = useRef(onGestureConfirmed)
  const candidateRef = useRef({ key: null, count: 0, noHandFrames: 0 })
  const cooldownUntilRef = useRef(0)
  const heldInsertedKeyRef = useRef(null)

  useEffect(() => {
    languageRef.current = language
  }, [language])

  useEffect(() => {
    autoInsertRef.current = autoInsert
  }, [autoInsert])

  useEffect(() => {
    onConfirmedRef.current = onGestureConfirmed
  }, [onGestureConfirmed])

  const [cameraActive, setCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const [wsStatus, setWsStatus] = useState('disconnected') // 'disconnected' | 'connecting' | 'connected' | 'error'
  const [detection, setDetection] = useState({
    handDetected: false,
    handsCount: 0,
    gestureKey: null,
    gestureName: null,
    category: null,
    handsRequired: null,
    sentence: null,
    translations: null,
    confidence: null,
    handedness: null,
    processingMs: 0,
    statusMessage: 'Camera is off. Click "Start Camera" to begin gesture detection.',
  })
  const [stabilityProgress, setStabilityProgress] = useState({
    gestureName: null,
    count: 0,
    threshold: stabilityThreshold,
  })
  const [cooldownRemainingMs, setCooldownRemainingMs] = useState(0)

  const clearOverlay = useCallback(() => {
    const canvas = overlayCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
  }, [])

  const drawLandmarks = useCallback((handsLandmarks) => {
    const canvas = overlayCanvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return

    const width = video.videoWidth || 640
    const height = video.videoHeight || 480
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)

    if (!handsLandmarks || handsLandmarks.length === 0) return

    handsLandmarks.forEach((landmarks, handIdx) => {
      if (!landmarks || landmarks.length !== 21) return
      const strokeColor = handIdx === 0 ? 'rgba(34, 211, 238, 0.85)' : 'rgba(52, 211, 153, 0.85)'
      const tipColor = handIdx === 0 ? '#22d3ee' : '#34d399'

      ctx.lineWidth = 3
      ctx.strokeStyle = strokeColor
      ctx.lineCap = 'round'
      for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
        const a = landmarks[startIdx]
        const b = landmarks[endIdx]
        ctx.beginPath()
        ctx.moveTo(a.x * width, a.y * height)
        ctx.lineTo(b.x * width, b.y * height)
        ctx.stroke()
      }

      landmarks.forEach((pt, idx) => {
        const cx = pt.x * width
        const cy = pt.y * height
        const isTip = idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20
        ctx.beginPath()
        ctx.arc(cx, cy, isTip ? 6 : 4, 0, Math.PI * 2)
        ctx.fillStyle = isTip ? tipColor : '#f8fafc'
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#082f49'
        ctx.stroke()
      })
    })
  }, [])

  const triggerConfirmed = useCallback(
    (payload, source = 'auto') => {
      cooldownUntilRef.current = Date.now() + cooldownMs
      setCooldownRemainingMs(cooldownMs)
      heldInsertedKeyRef.current = payload.gestureKey
      if (onConfirmedRef.current) {
        onConfirmedRef.current({
          ...payload,
          source,
          timestamp: new Date().toISOString(),
        })
      }
    },
    [cooldownMs]
  )

  const handleServerResult = useCallback(
    (data) => {
      const handDetected = Boolean(data.hand_detected)
      const gestureKey = data.gesture_key || null
      const confidence = typeof data.confidence === 'number' ? data.confidence : null
      const allHands =
        Array.isArray(data.hands_landmarks) && data.hands_landmarks.length > 0
          ? data.hands_landmarks
          : data.landmarks?.length === 21
          ? [data.landmarks]
          : []

      drawLandmarks(handDetected ? allHands : [])

      setDetection({
        handDetected,
        handsCount: data.hands_count || (handDetected ? allHands.length : 0),
        gestureKey,
        gestureName: data.gesture_name || null,
        category: data.category || null,
        handsRequired: data.hands_required || null,
        sentence: data.sentence || null,
        translations: data.translations || null,
        confidence,
        handedness: data.handedness || null,
        processingMs: data.processing_ms || 0,
        statusMessage:
          data.status_message ||
          (handDetected
            ? 'Gesture not recognized'
            : 'No hand detected. Position your hand clearly inside the frame.'),
      })

      if (!handDetected) {
        candidateRef.current.noHandFrames += 1
        candidateRef.current.count = 0
        candidateRef.current.key = null
        if (candidateRef.current.noHandFrames >= 3) {
          heldInsertedKeyRef.current = null
        }
        setStabilityProgress({ gestureName: null, count: 0, threshold: stabilityThreshold })
        return
      }

      candidateRef.current.noHandFrames = 0

      if (!gestureKey || (confidence !== null && confidence < 0.65)) {
        candidateRef.current.key = null
        candidateRef.current.count = 0
        setStabilityProgress({ gestureName: null, count: 0, threshold: stabilityThreshold })
        return
      }

      // If user switches to a completely different gesture, allow it once stabilized & cooldown expires
      if (candidateRef.current.key === gestureKey) {
        candidateRef.current.count = Math.min(candidateRef.current.count + 1, stabilityThreshold)
      } else {
        candidateRef.current.key = gestureKey
        candidateRef.current.count = 1
      }

      setStabilityProgress({
        gestureName: data.gesture_name,
        count: candidateRef.current.count,
        threshold: stabilityThreshold,
      })

      const now = Date.now()
      const cooldownPassed = now >= cooldownUntilRef.current
      const notHeldDuplicate = gestureKey !== heldInsertedKeyRef.current

      if (
        autoInsertRef.current &&
        candidateRef.current.count >= stabilityThreshold &&
        cooldownPassed &&
        notHeldDuplicate
      ) {
        triggerConfirmed(
          {
            gestureKey,
            gestureName: data.gesture_name,
            sentence: data.sentence,
            translations: data.translations,
            confidence,
          },
          'auto'
        )
      }
    },
    [drawLandmarks, stabilityThreshold, triggerConfirmed]
  )

  const connectWebSocket = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
      return
    }
    setWsStatus('connecting')
    const ws = new WebSocket(getGestureWebSocketUrl())
    wsRef.current = ws

    ws.onopen = () => {
      setWsStatus('connected')
      inFlightRef.current = false
    }

    ws.onmessage = (event) => {
      inFlightRef.current = false
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'recognition') {
          handleServerResult(data)
        }
      } catch {
        // ignore malformed packet
      }
    }

    ws.onerror = () => {
      inFlightRef.current = false
      setWsStatus('error')
    }

    ws.onclose = () => {
      inFlightRef.current = false
      setWsStatus('disconnected')
    }
  }, [handleServerResult])

  const captureAndSendFrame = useCallback(() => {
    const video = videoRef.current
    const ws = wsRef.current
    if (!video || !ws || ws.readyState !== WebSocket.OPEN) return
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return

    const now = Date.now()
    if (inFlightRef.current && now - lastSentAtRef.current < 2000) {
      return
    }

    if (!captureCanvasRef.current) {
      captureCanvasRef.current = document.createElement('canvas')
    }
    const targetW = 480
    const targetH = Math.max(240, Math.round((targetW * video.videoHeight) / video.videoWidth))
    const canvas = captureCanvasRef.current
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, targetW, targetH)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72)

    inFlightRef.current = true
    lastSentAtRef.current = now
    frameIdRef.current += 1
    ws.send(
      JSON.stringify({
        type: 'frame',
        frame_id: frameIdRef.current,
        image_base64: dataUrl,
        language: languageRef.current,
      })
    )
  }, [])

  const stopCamera = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (wsRef.current) {
      try {
        wsRef.current.close()
      } catch {
        // ignore
      }
      wsRef.current = null
    }
    if (streamRef.current && !externalStream) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current && !externalStream) {
      videoRef.current.srcObject = null
    }
    inFlightRef.current = false
    candidateRef.current = { key: null, count: 0, noHandFrames: 0 }
    heldInsertedKeyRef.current = null
    clearOverlay()
    setCameraActive(false)
    setWsStatus('disconnected')
    setStabilityProgress({ gestureName: null, count: 0, threshold: stabilityThreshold })
    setDetection({
      handDetected: false,
      gestureKey: null,
      gestureName: null,
      sentence: null,
      translations: null,
      confidence: null,
      handedness: null,
      processingMs: 0,
      statusMessage: 'Camera stopped. Click "Start Camera" when ready.',
    })
  }, [clearOverlay, externalStream, stabilityThreshold])

  const startCamera = useCallback(async () => {
    setCameraError('')
    if (externalStream) {
      streamRef.current = externalStream
      if (videoRef.current) {
        videoRef.current.srcObject = externalStream
      }
      setCameraActive(true)
      connectWebSocket()
      return true
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg = 'Camera access requires a modern browser on localhost or HTTPS.'
      setCameraError(msg)
      return false
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
      setCameraActive(true)
      setDetection((prev) => ({
        ...prev,
        statusMessage: 'Camera active — show a supported hand gesture to begin.',
      }))
      connectWebSocket()
      return true
    } catch (err) {
      let friendly = 'Unable to access webcam.'
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        friendly =
          'Camera permission was denied. Please allow camera access in your browser site settings and click "Start Camera" again.'
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        friendly = 'No camera device was found on this computer.'
      } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        friendly = 'Camera is currently busy in another application or browser tab.'
      } else if (err?.message) {
        friendly = err.message
      }
      setCameraError(friendly)
      setCameraActive(false)
      return false
    }
  }, [connectWebSocket, externalStream])

  // Sync externalStream (when embedded in VideoMeeting)
  useEffect(() => {
    if (!externalStream) return
    if (!enabled) {
      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }
      if (wsRef.current) {
        wsRef.current.close()
        wsRef.current = null
      }
      clearOverlay()
      setCameraActive(false)
      return
    }
    streamRef.current = externalStream
    if (videoRef.current && videoRef.current.srcObject !== externalStream) {
      videoRef.current.srcObject = externalStream
    }
    setCameraActive(true)
    connectWebSocket()
  }, [clearOverlay, connectWebSocket, enabled, externalStream])

  // Frame loop + cooldown countdown updater
  useEffect(() => {
    if (!cameraActive || !enabled) return
    timerRef.current = setInterval(() => {
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        connectWebSocket()
      } else {
        captureAndSendFrame()
      }
      const rem = Math.max(0, cooldownUntilRef.current - Date.now())
      setCooldownRemainingMs(rem)
    }, 90)

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current)
        timerRef.current = null
      }
    }
  }, [cameraActive, captureAndSendFrame, connectWebSocket, enabled])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (wsRef.current) {
        try {
          wsRef.current.close()
        } catch {
          // ignore
        }
      }
      if (streamRef.current && !externalStream) {
        streamRef.current.getTracks().forEach((t) => t.stop())
      }
    }
  }, [externalStream])

  const confirmManualGesture = useCallback(() => {
    if (!detection.gestureKey) return false
    triggerConfirmed(
      {
        gestureKey: detection.gestureKey,
        gestureName: detection.gestureName,
        sentence: detection.sentence,
        translations: detection.translations,
        confidence: detection.confidence,
      },
      'manual'
    )
    return true
  }, [detection, triggerConfirmed])

  const resetDetectionLock = useCallback(() => {
    heldInsertedKeyRef.current = null
    cooldownUntilRef.current = 0
    setCooldownRemainingMs(0)
    candidateRef.current = { key: null, count: 0, noHandFrames: 0 }
    setStabilityProgress({ gestureName: null, count: 0, threshold: stabilityThreshold })
  }, [stabilityThreshold])

  return {
    videoRef,
    overlayCanvasRef,
    cameraActive,
    cameraError,
    wsStatus,
    detection,
    stabilityProgress,
    cooldownRemainingMs,
    startCamera,
    stopCamera,
    confirmManualGesture,
    resetDetectionLock,
  }
}
