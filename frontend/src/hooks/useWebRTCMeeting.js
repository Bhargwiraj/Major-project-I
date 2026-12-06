import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchMeetingRoomInfo, getRoomWebSocketUrl } from '../services/api'

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

export function useWebRTCMeeting({
  onIncomingGesture,
  onIncomingChat,
} = {}) {
  const clientIdRef = useRef(
    `sb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  )
  const wsRef = useRef(null)
  const pcRef = useRef(null)
  const localStreamRef = useRef(null)
  const pendingIceRef = useRef([])

  const onIncomingGestureRef = useRef(onIncomingGesture)
  const onIncomingChatRef = useRef(onIncomingChat)

  useEffect(() => {
    onIncomingGestureRef.current = onIncomingGesture
  }, [onIncomingGesture])

  useEffect(() => {
    onIncomingChatRef.current = onIncomingChat
  }, [onIncomingChat])

  const [inCall, setInCall] = useState(false)
  const [roomId, setRoomId] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [connectionStatus, setConnectionStatus] = useState('idle') // 'idle' | 'joining' | 'waiting' | 'connecting' | 'connected' | 'disconnected' | 'error'
  const [errorMessage, setErrorMessage] = useState('')
  const [mediaNotice, setMediaNotice] = useState('')

  const [localStream, setLocalStream] = useState(null)
  const [remoteStream, setRemoteStream] = useState(null)
  const [micEnabled, setMicEnabled] = useState(true)
  const [cameraEnabled, setCameraEnabled] = useState(true)

  const [peerInfo, setPeerInfo] = useState(null)
  const [messages, setMessages] = useState([])
  const [latestIncomingGesture, setLatestIncomingGesture] = useState(null)

  const cleanupPeerConnection = useCallback(() => {
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null
        pcRef.current.ontrack = null
        pcRef.current.onconnectionstatechange = null
        pcRef.current.oniceconnectionstatechange = null
        pcRef.current.close()
      } catch {
        // ignore
      }
      pcRef.current = null
    }
    pendingIceRef.current = []
    setRemoteStream(null)
  }, [])

  const closeEverything = useCallback(() => {
    cleanupPeerConnection()
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'leave' }))
        }
        wsRef.current.close()
      } catch {
        // ignore
      }
      wsRef.current = null
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop())
      localStreamRef.current = null
    }
    setLocalStream(null)
    setPeerInfo(null)
    setInCall(false)
    setConnectionStatus('idle')
  }, [cleanupPeerConnection])

  const createPeerConnection = useCallback((ws) => {
    cleanupPeerConnection()
    const pc = new RTCPeerConnection(ICE_CONFIG)
    pcRef.current = pc

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current)
      })
    }

    const inboundStream = new MediaStream()
    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0])
      } else if (event.track) {
        inboundStream.addTrack(event.track)
        setRemoteStream(new MediaStream(inboundStream.getTracks()))
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'ice_candidate',
            candidate: event.candidate,
          })
        )
      }
    }

    const syncState = () => {
      const state = pc.connectionState || pc.iceConnectionState
      if (state === 'connected' || state === 'completed') {
        setConnectionStatus('connected')
      } else if (state === 'connecting' || state === 'checking') {
        setConnectionStatus('connecting')
      } else if (state === 'disconnected' || state === 'failed') {
        setConnectionStatus('disconnected')
      }
    }

    pc.onconnectionstatechange = syncState
    pc.oniceconnectionstatechange = syncState

    return pc
  }, [cleanupPeerConnection])

  const flushPendingIce = useCallback(async (pc) => {
    while (pendingIceRef.current.length > 0) {
      const cand = pendingIceRef.current.shift()
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand))
      } catch {
        // ignore stale ICE candidate
      }
    }
  }, [])

  const acquireLocalMedia = useCallback(async () => {
    setMediaNotice('')
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMediaNotice('Browser media devices unavailable (requires HTTPS or localhost). Joining in text/gesture mode.')
      setMicEnabled(false)
      setCameraEnabled(false)
      return null
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: true,
      })
      setMicEnabled(true)
      setCameraEnabled(true)
      return stream
    } catch (err) {
      // Fallback gracefully: try video-only, then audio-only
      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
          audio: false,
        })
        setMicEnabled(false)
        setCameraEnabled(true)
        setMediaNotice('Microphone unavailable or denied. Video connected with mic off.')
        return videoOnly
      } catch {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: true,
          })
          setMicEnabled(true)
          setCameraEnabled(false)
          setMediaNotice('Camera unavailable or denied. Audio connected with camera off.')
          return audioOnly
        } catch {
          setMicEnabled(false)
          setCameraEnabled(false)
          const reason =
            err?.name === 'NotAllowedError'
              ? 'Camera/microphone permission denied.'
              : 'Camera/microphone unavailable on this device.'
          setMediaNotice(`${reason} Joined in receive-only, gesture & chat mode.`)
          return null
        }
      }
    }
  }, [])

  const joinRoom = useCallback(
    async ({ roomId: targetRoomId, name, language = 'en' }) => {
      const normalizedRoom = (targetRoomId || '').trim().toUpperCase()
      if (!normalizedRoom) {
        setErrorMessage('Please enter a valid Meeting Room ID.')
        return false
      }

      setErrorMessage('')
      setConnectionStatus('joining')

      // 1. Validate room exists and has capacity before acquiring streams
      try {
        const info = await fetchMeetingRoomInfo(normalizedRoom)
        if (!info.exists) {
          setErrorMessage(`Room "${normalizedRoom}" was not found. Click "Create Meeting" or check the ID.`)
          setConnectionStatus('error')
          return false
        }
        if (info.is_full) {
          setErrorMessage(`Room "${normalizedRoom}" already has 2 participants (1-to-1 limit reached).`)
          setConnectionStatus('error')
          return false
        }
      } catch (err) {
        setErrorMessage(err?.message || 'Unable to verify room with backend.')
        setConnectionStatus('error')
        return false
      }

      // 2. Acquire camera/microphone stream
      const stream = await acquireLocalMedia()
      localStreamRef.current = stream
      setLocalStream(stream)

      // 3. Connect signaling WebSocket
      const wsUrl = getRoomWebSocketUrl(normalizedRoom, {
        clientId: clientIdRef.current,
        name: name?.trim() || 'Participant',
        language,
      })

      const ws = new WebSocket(wsUrl)
      wsRef.current = ws
      setRoomId(normalizedRoom)
      setDisplayName(name?.trim() || 'Participant')
      setMessages([])
      setLatestIncomingGesture(null)

      ws.onmessage = async (event) => {
        let data
        try {
          data = JSON.parse(event.data)
        } catch {
          return
        }

        if (data.type === 'error') {
          setErrorMessage(data.message || 'Meeting error occurred.')
          setConnectionStatus('error')
          closeEverything()
          return
        }

        if (data.type === 'room_joined') {
          setInCall(true)
          const existingPeers = data.participants || []
          if (existingPeers.length > 0) {
            setPeerInfo(existingPeers[0])
            setConnectionStatus('connecting')
            const pc = createPeerConnection(ws)
            // Send media_state immediately if local stream fell back
            ws.send(
              JSON.stringify({
                type: 'media_state',
                mic_enabled: Boolean(localStreamRef.current?.getAudioTracks().some((t) => t.enabled)),
                camera_enabled: Boolean(localStreamRef.current?.getVideoTracks().some((t) => t.enabled)),
              })
            )
            ws.send(JSON.stringify({ type: 'peer_ready' }))
            void pc
          } else {
            setPeerInfo(null)
            setConnectionStatus('waiting')
          }
          return
        }

        if (data.type === 'peer_joined') {
          setPeerInfo(data.participant)
          setConnectionStatus('connecting')
          ws.send(
            JSON.stringify({
              type: 'media_state',
              mic_enabled: Boolean(localStreamRef.current?.getAudioTracks().some((t) => t.enabled)),
              camera_enabled: Boolean(localStreamRef.current?.getVideoTracks().some((t) => t.enabled)),
            })
          )
          return
        }

        if (data.type === 'peer_ready') {
          setConnectionStatus('connecting')
          const pc = createPeerConnection(ws)
          try {
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            })
            await pc.setLocalDescription(offer)
            ws.send(JSON.stringify({ type: 'offer', sdp: pc.localDescription }))
          } catch (err) {
            setErrorMessage(`WebRTC offer failed: ${err?.message || err}`)
          }
          return
        }

        if (data.type === 'offer') {
          const pc = pcRef.current || createPeerConnection(ws)
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp))
            await flushPendingIce(pc)
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            ws.send(JSON.stringify({ type: 'answer', sdp: pc.localDescription }))
          } catch (err) {
            setErrorMessage(`WebRTC answer failed: ${err?.message || err}`)
          }
          return
        }

        if (data.type === 'answer') {
          const pc = pcRef.current
          if (!pc) return
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp))
            await flushPendingIce(pc)
          } catch (err) {
            setErrorMessage(`WebRTC remote answer error: ${err?.message || err}`)
          }
          return
        }

        if (data.type === 'ice_candidate' && data.candidate) {
          const pc = pcRef.current
          if (!pc || !pc.remoteDescription) {
            pendingIceRef.current.push(data.candidate)
          } else {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(data.candidate))
            } catch {
              // ignore incompatible ICE candidate
            }
          }
          return
        }

        if (data.type === 'media_state') {
          setPeerInfo((prev) =>
            prev
              ? {
                  ...prev,
                  mic_enabled:
                    data.mic_enabled !== undefined ? data.mic_enabled : prev.mic_enabled,
                  camera_enabled:
                    data.camera_enabled !== undefined ? data.camera_enabled : prev.camera_enabled,
                }
              : prev
          )
          return
        }

        if (data.type === 'language_change') {
          setPeerInfo((prev) =>
            prev ? { ...prev, language: data.language || prev.language } : prev
          )
          return
        }

        if (data.type === 'gesture_message') {
          const item = {
            ...data,
            direction: 'incoming',
          }
          setMessages((prev) => [...prev, item])
          setLatestIncomingGesture(item)
          if (onIncomingGestureRef.current) {
            onIncomingGestureRef.current(item)
          }
          return
        }

        if (data.type === 'chat_message') {
          const item = {
            ...data,
            direction: 'incoming',
          }
          setMessages((prev) => [...prev, item])
          if (onIncomingChatRef.current) {
            onIncomingChatRef.current(item)
          }
          return
        }

        if (data.type === 'peer_left') {
          cleanupPeerConnection()
          setPeerInfo(null)
          setConnectionStatus('waiting')
          setMessages((prev) => [
            ...prev,
            {
              id: `sys-${Date.now()}`,
              type: 'system',
              text: `${data.name || 'Participant'} left the meeting.`,
              timestamp: new Date().toISOString(),
            },
          ])
        }
      }

      ws.onerror = () => {
        setErrorMessage('Signaling WebSocket connection failed. Ensure FastAPI backend is running on port 8000.')
        setConnectionStatus('error')
      }

      ws.onclose = () => {
        setInCall(false)
      }

      return true
    },
    [acquireLocalMedia, cleanupPeerConnection, closeEverything, createPeerConnection, flushPendingIce]
  )

  const toggleMic = useCallback(() => {
    const stream = localStreamRef.current
    const nextState = !micEnabled
    if (stream) {
      stream.getAudioTracks().forEach((track) => {
        track.enabled = nextState
      })
    }
    setMicEnabled(nextState)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'media_state', mic_enabled: nextState }))
    }
  }, [micEnabled])

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current
    const nextState = !cameraEnabled
    if (stream) {
      stream.getVideoTracks().forEach((track) => {
        track.enabled = nextState
      })
    }
    setCameraEnabled(nextState)
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'media_state', camera_enabled: nextState }))
    }
  }, [cameraEnabled])

  const syncLanguage = useCallback((lang) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'language_change', language: lang }))
    }
  }, [])

  const sendChatMessage = useCallback(
    (text, kind = 'chat', sourceLanguage = 'en') => {
      const clean = (text || '').trim()
      if (!clean || wsRef.current?.readyState !== WebSocket.OPEN) return false
      const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const payload = {
        type: 'chat_message',
        id,
        text: clean,
        kind,
        source_language: sourceLanguage,
      }
      wsRef.current.send(JSON.stringify(payload))
      setMessages((prev) => [
        ...prev,
        {
          id,
          type: 'chat_message',
          sender_id: clientIdRef.current,
          sender_name: displayName || 'You',
          text: clean,
          original_text: clean,
          source_language: sourceLanguage,
          kind,
          direction: 'outgoing',
          timestamp: new Date().toISOString(),
        },
      ])
      return true
    },
    [displayName]
  )

  const sendGestureMessage = useCallback(
    ({
      gestureKey = null,
      gestureName = null,
      text,
      sourceLanguage = 'en',
      translations = null,
      confidence = null,
    }) => {
      const clean = (text || '').trim()
      if (!clean && !gestureKey) return false
      if (wsRef.current?.readyState !== WebSocket.OPEN) return false
      const id = `gest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      wsRef.current.send(
        JSON.stringify({
          type: 'gesture_message',
          id,
          gesture_key: gestureKey,
          gesture_name: gestureName,
          text: clean,
          source_language: sourceLanguage,
          confidence,
        })
      )
      setMessages((prev) => [
        ...prev,
        {
          id,
          type: 'gesture_message',
          sender_id: clientIdRef.current,
          sender_name: displayName || 'You',
          gesture_key: gestureKey,
          gesture_name: gestureName || 'Phrase',
          canonical_text: clean,
          original_text: clean,
          source_language: sourceLanguage,
          translations: translations || { en: clean, hi: clean, es: clean },
          confidence,
          direction: 'outgoing',
          timestamp: new Date().toISOString(),
        },
      ])
      return true
    },
    [displayName]
  )

  useEffect(() => {
    return () => {
      closeEverything()
    }
  }, [closeEverything])

  return {
    clientId: clientIdRef.current,
    inCall,
    roomId,
    displayName,
    connectionStatus,
    errorMessage,
    mediaNotice,
    localStream,
    remoteStream,
    micEnabled,
    cameraEnabled,
    peerInfo,
    messages,
    latestIncomingGesture,
    joinRoom,
    endCall: closeEverything,
    toggleMic,
    toggleCamera,
    syncLanguage,
    sendChatMessage,
    sendGestureMessage,
    setErrorMessage,
  }
}
