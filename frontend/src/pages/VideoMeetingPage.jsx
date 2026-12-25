import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Hand,
  Info,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  PlusCircle,
  Send,
  UserCheck,
  Users,
  Video,
  Volume2,
} from 'lucide-react'
import { useAppContext } from '../context/AppContext'
import { useGestureRecognizer } from '../hooks/useGestureRecognizer'
import { useSpeaker } from '../hooks/useSpeaker'
import { useSpeechToText } from '../hooks/useSpeechToText'
import { useWebRTCMeeting } from '../hooks/useWebRTCMeeting'
import { createMeetingRoom } from '../services/api'
import LanguageSelector from '../components/LanguageSelector'
import StatusBadge from '../components/StatusBadge'

export default function VideoMeetingPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    selectedLanguage,
    setSelectedLanguage,
    backendStatus,
    addHistoryItem,
    setActiveRoomId,
    pendingCallPayload,
    setPendingCallPayload,
  } = useAppContext()

  const speaker = useSpeaker({
    initialLanguage: selectedLanguage,
    backendTtsEnabled: backendStatus.online ? backendStatus.backendTtsReady !== false : true,
  })

  const [hostName, setHostName] = useState('User A')
  const [joinName, setJoinName] = useState('User B')
  const [joinRoomInput, setJoinRoomInput] = useState(
    () => (searchParams.get('room') || '').toUpperCase()
  )
  const [isCreating, setIsCreating] = useState(false)
  const [copiedState, setCopiedState] = useState('')
  const [chatInput, setChatInput] = useState('')
  const [gestureCamEnabled, setGestureCamEnabled] = useState(true)
  const [autoSendGestures, setAutoSendGestures] = useState(true)
  const [autoSpeakIncoming, setAutoSpeakIncoming] = useState(false)
  const [autoSendCaptions, setAutoSendCaptions] = useState(true)
  const [showNetworkNote, setShowNetworkNote] = useState(false)

  const remoteVideoRef = useRef(null)
  const messagesEndRef = useRef(null)
  const selectedLangRef = useRef(selectedLanguage)
  const autoSpeakRef = useRef(autoSpeakIncoming)

  useEffect(() => {
    selectedLangRef.current = selectedLanguage
  }, [selectedLanguage])

  useEffect(() => {
    autoSpeakRef.current = autoSpeakIncoming
  }, [autoSpeakIncoming])

  const handleIncomingGesture = useCallback(
    (item) => {
      const translated =
        item.translations?.[selectedLangRef.current] || item.canonical_text || ''
      addHistoryItem({
        type: 'call',
        gestureKey: item.gesture_key,
        gestureName: item.gesture_name,
        text: item.canonical_text || translated,
        translatedText: translated,
        language: selectedLangRef.current,
        confidence: item.confidence,
        roomId: item.room_id,
        participant: item.sender_name,
      })
      if (autoSpeakRef.current && translated) {
        void speaker.speak(translated, selectedLangRef.current)
      }
    },
    [addHistoryItem, speaker]
  )

  const handleIncomingChat = useCallback(
    (item) => {
      const translated = item.translations?.[selectedLangRef.current] || item.text
      addHistoryItem({
        type: item.kind === 'caption' ? 'speech' : 'call',
        text: item.text,
        translatedText: translated,
        language: selectedLangRef.current,
        participant: item.sender_name,
      })
    },
    [addHistoryItem]
  )

  const {
    inCall,
    roomId,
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
    endCall,
    toggleMic,
    toggleCamera,
    syncLanguage,
    sendChatMessage,
    sendGestureMessage,
    setErrorMessage,
  } = useWebRTCMeeting({
    onIncomingGesture: handleIncomingGesture,
    onIncomingChat: handleIncomingChat,
  })

  // Attach remote stream to <video>
  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream || null
    }
  }, [remoteStream])

  // Track active room ID in global context
  useEffect(() => {
    if (inCall && roomId) {
      setActiveRoomId(roomId)
    }
  }, [inCall, roomId, setActiveRoomId])

  // Auto-scroll message feed
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' })
  }, [messages])

  // Gesture recognition running directly on local WebRTC stream when toggled ON
  const handleLocalCallGesture = useCallback(
    (payload) => {
      if (!inCall) return
      const textInLang =
        payload.translations?.[selectedLanguage] || payload.sentence || ''
      const sent = sendGestureMessage({
        gestureKey: payload.gestureKey,
        gestureName: payload.gestureName,
        text: textInLang,
        sourceLanguage: selectedLanguage,
        translations: payload.translations,
        confidence: payload.confidence,
      })
      if (sent) {
        addHistoryItem({
          type: 'call',
          gestureKey: payload.gestureKey,
          gestureName: payload.gestureName,
          text: payload.translations?.[selectedLanguage] || textInLang,
          translatedText: textInLang,
          language: selectedLanguage,
          confidence: payload.confidence,
          roomId,
          participant: 'You',
        })
      }
    },
    [addHistoryItem, inCall, roomId, selectedLanguage, sendGestureMessage]
  )

  const gestureRecognizer = useGestureRecognizer({
    language: selectedLanguage,
    autoInsert: autoSendGestures,
    stabilityThreshold: 4,
    cooldownMs: 2500,
    externalStream: localStream,
    enabled: inCall && gestureCamEnabled && cameraEnabled && Boolean(localStream),
    preferBrowserWasm: Boolean(backendStatus.online && !backendStatus.mediapipeReady),
    onGestureConfirmed: handleLocalCallGesture,
  })

  // Attach localStream to local video element even if gesture detection is paused
  useEffect(() => {
    if (gestureRecognizer.videoRef.current) {
      gestureRecognizer.videoRef.current.srcObject = localStream || null
    }
  }, [gestureRecognizer.videoRef, localStream, inCall])

  // Speech-to-Text live captions
  const stt = useSpeechToText({
    language: selectedLanguage,
    onFinalCaption: (caption) => {
      if (inCall && autoSendCaptions) {
        sendChatMessage(caption, 'caption', selectedLanguage)
        addHistoryItem({
          type: 'speech',
          text: caption,
          translatedText: caption,
          language: selectedLanguage,
          roomId,
          participant: 'You',
        })
      } else {
        setChatInput((prev) => (prev ? `${prev} ${caption}` : caption))
      }
    },
  })

  const handleCreateMeeting = async (e) => {
    e.preventDefault()
    setErrorMessage('')
    setIsCreating(true)
    try {
      const created = await createMeetingRoom(hostName || 'User A')
      setJoinRoomInput(created.room_id)
      setSearchParams({ room: created.room_id })
      await joinRoom({
        roomId: created.room_id,
        name: hostName || 'User A',
        language: selectedLanguage,
      })
    } catch (err) {
      setErrorMessage(err?.message || 'Failed to create meeting room.')
    } finally {
      setIsCreating(false)
    }
  }

  const handleJoinMeeting = async (e) => {
    e.preventDefault()
    const cleanId = joinRoomInput.trim().toUpperCase()
    if (cleanId) {
      setSearchParams({ room: cleanId })
    }
    await joinRoom({
      roomId: cleanId,
      name: joinName || 'User B',
      language: selectedLanguage,
    })
  }

  const handleCopy = async (value, tag) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedState(tag)
      setTimeout(() => setCopiedState(''), 2000)
    } catch {
      setCopiedState('manual')
    }
  }

  const handleLanguageChange = (newLang) => {
    setSelectedLanguage(newLang)
    syncLanguage(newLang)
  }

  const handleSendChat = (e) => {
    e.preventDefault()
    if (!chatInput.trim()) return
    const ok = sendChatMessage(chatInput, 'chat', selectedLanguage)
    if (ok) {
      addHistoryItem({
        type: 'call',
        text: chatInput.trim(),
        translatedText: chatInput.trim(),
        language: selectedLanguage,
        roomId,
        participant: 'You',
      })
      setChatInput('')
    }
  }

  const handleSendPendingMessage = () => {
    if (!pendingCallPayload || !inCall) return
    const sent = sendGestureMessage({
      gestureKey: pendingCallPayload.gestureKey,
      gestureName: pendingCallPayload.gestureName,
      text: pendingCallPayload.text,
      sourceLanguage: pendingCallPayload.sourceLanguage || selectedLanguage,
      translations: pendingCallPayload.translations,
      confidence: pendingCallPayload.confidence,
    })
    if (sent) {
      setPendingCallPayload(null)
    }
  }

  const handleEndCall = () => {
    stt.stopListening()
    endCall()
    setActiveRoomId('')
  }

  const statusTone =
    connectionStatus === 'connected'
      ? 'success'
      : connectionStatus === 'connecting' || connectionStatus === 'joining'
      ? 'cyan'
      : connectionStatus === 'waiting'
      ? 'warning'
      : connectionStatus === 'error' || connectionStatus === 'disconnected'
      ? 'danger'
      : 'neutral'

  const statusLabel = {
    idle: 'Not in call',
    joining: 'Joining room...',
    waiting: 'Waiting for participant',
    connecting: 'Connecting WebRTC P2P...',
    connected: 'Connected (1-to-1 P2P)',
    disconnected: 'Participant disconnected',
    error: 'Connection error',
  }[connectionStatus]

  // PRE-CALL LOBBY
  if (!inCall) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              One-to-One Video Meeting
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Real WebRTC peer-to-peer video calls with live sign gesture detection, 3-language
              translation, and speech captions.
            </p>
          </div>
          <LanguageSelector
            id="lobby-language-select"
            label="Your Display Language"
            compact
            value={selectedLanguage}
            onChange={handleLanguageChange}
          />
        </div>

        {pendingCallPayload && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/35 bg-cyan-950/30 p-4 text-sm text-cyan-100">
            <div>
              <p className="font-semibold">Message ready from Gesture Recognition:</p>
              <p className="text-cyan-300">&ldquo;{pendingCallPayload.text}&rdquo;</p>
            </div>
            <span className="text-xs text-slate-300">
              Create or join a meeting below to send it to the other participant.
            </span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-200"
          >
            {errorMessage}
          </div>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          {/* Create Meeting Card */}
          <form
            onSubmit={handleCreateMeeting}
            className="flex flex-col justify-between space-y-5 rounded-2xl border border-cyan-500/30 bg-[#0b162c] p-6 shadow-xl"
          >
            <div className="space-y-4">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
                <PlusCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Create a New Meeting</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Generate a unique Room ID (`SB-XXXX-XXXX`) and invite another participant to join
                  your 1-to-1 call.
                </p>
              </div>
              <div>
                <label
                  htmlFor="host-name-input"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
                >
                  Your Display Name
                </label>
                <input
                  id="host-name-input"
                  type="text"
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  required
                  maxLength={40}
                  className="w-full rounded-xl border border-slate-700 bg-[#060d1b] px-4 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400 disabled:opacity-50"
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              {isCreating ? 'Creating Room...' : 'Create Meeting'}
            </button>
          </form>

          {/* Join Meeting Card */}
          <form
            onSubmit={handleJoinMeeting}
            className="flex flex-col justify-between space-y-5 rounded-2xl border border-slate-800 bg-[#0b162c] p-6 shadow-xl"
          >
            <div className="space-y-4">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                <Users className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Join with Room ID</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Enter the meeting Room ID shared by the host to start a two-way WebRTC video
                  call.
                </p>
              </div>
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="join-name-input"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
                  >
                    Your Display Name
                  </label>
                  <input
                    id="join-name-input"
                    type="text"
                    value={joinName}
                    onChange={(e) => setJoinName(e.target.value)}
                    required
                    maxLength={40}
                    className="w-full rounded-xl border border-slate-700 bg-[#060d1b] px-4 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="join-room-input"
                    className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-400"
                  >
                    Meeting Room ID
                  </label>
                  <input
                    id="join-room-input"
                    type="text"
                    value={joinRoomInput}
                    onChange={(e) => setJoinRoomInput(e.target.value.toUpperCase())}
                    placeholder="e.g. SB-7K4M-9P2Q"
                    required
                    className="w-full rounded-xl border border-slate-700 bg-[#060d1b] px-4 py-2.5 font-mono text-sm uppercase tracking-wider text-cyan-200 placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!joinRoomInput.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-[#0d1f3f] px-5 py-3 text-sm font-semibold text-cyan-200 transition hover:bg-[#132c57] disabled:opacity-40"
            >
              <UserCheck className="h-4 w-4" aria-hidden="true" />
              Join Meeting
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#081123] p-4 text-xs text-slate-400">
          <strong className="text-slate-200">Networking Note:</strong> Localhost &amp; same-LAN
          WebRTC calls connect directly via host candidates and configured public STUN servers (
          <code>stun.l.google.com:19302</code>). Deploying over the public internet across strict
          symmetric NATs or non-localhost origins requires HTTPS and a dedicated TURN relay server.
        </div>
      </div>
    )
  }

  // ACTIVE VIDEO MEETING ROOM
  const inviteUrl = `${window.location.origin}/meeting?room=${encodeURIComponent(roomId)}`
  const incomingDisplaySentence = latestIncomingGesture
    ? latestIncomingGesture.translations?.[selectedLanguage] ||
      latestIncomingGesture.canonical_text
    : ''

  return (
    <div className="space-y-4">
      {/* Meeting Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0b162c] px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-[#060d1b] px-3 py-1.5">
            <span className="text-xs text-slate-400">Room ID:</span>
            <span className="font-mono text-sm font-bold tracking-wider text-cyan-300">
              {roomId}
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleCopy(roomId, 'id')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white"
          >
            {copiedState === 'id' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedState === 'id' ? 'Copied ID!' : 'Copy Room ID'}
          </button>

          <button
            type="button"
            onClick={() => handleCopy(inviteUrl, 'link')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white"
          >
            {copiedState === 'link' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedState === 'link' ? 'Copied Link!' : 'Copy Invite Link'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>
          <button
            type="button"
            onClick={() => setShowNetworkNote((s) => !s)}
            aria-label="Toggle WebRTC network details"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-cyan-300"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showNetworkNote && (
        <div className="rounded-xl border border-cyan-500/25 bg-[#081123] p-3 text-xs text-slate-300">
          STUN configured: <code>stun:stun.l.google.com:19302</code>. Localhost/LAN calls succeed
          via host ICE candidates; public-network calls behind strict NATs require a TURN server and
          HTTPS.
        </div>
      )}

      {mediaNotice && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
          {mediaNotice}
        </div>
      )}

      {pendingCallPayload && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/40 bg-cyan-950/35 px-4 py-2.5 text-xs text-cyan-100">
          <span>
            Queued message from Gesture Recognition:{' '}
            <strong>&ldquo;{pendingCallPayload.text}&rdquo;</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSendPendingMessage}
              className="rounded-lg bg-cyan-500 px-3 py-1 font-semibold text-slate-950 hover:bg-cyan-400"
            >
              Send Now to Participant
            </button>
            <button
              type="button"
              onClick={() => setPendingCallPayload(null)}
              className="text-slate-400 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Call Grid */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Video Stage (Left 8 cols) */}
        <div className="space-y-4 lg:col-span-8">
          <div className="grid gap-4 md:grid-cols-2">
            {/* Remote Participant Stage */}
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-slate-800 bg-[#040914] md:col-span-2">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                aria-label="Remote participant video"
                className="h-full w-full object-contain"
              />

              {(!peerInfo || !remoteStream) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
                    <Users className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <p className="text-base font-semibold text-white">
                    {peerInfo
                      ? `Connecting video stream with ${peerInfo.name}...`
                      : `Waiting for another participant to join ${roomId}`}
                  </p>
                  <p className="max-w-md text-xs text-slate-400">
                    Open a second browser window or tab, go to Video Meeting, and enter Room ID{' '}
                    <span className="font-mono text-cyan-300">{roomId}</span>.
                  </p>
                </div>
              )}

              {peerInfo && (
                <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-slate-700 bg-[#060d1b]/85 px-3 py-1 text-xs font-semibold text-white">
                    {peerInfo.name} ({(peerInfo.language || 'en').toUpperCase()})
                  </span>
                  {peerInfo.mic_enabled === false && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/80 px-2.5 py-1 text-[11px] font-semibold text-white">
                      <MicOff className="h-3 w-3" /> Muted
                    </span>
                  )}
                  {peerInfo.camera_enabled === false && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/80 px-2.5 py-1 text-[11px] font-semibold text-slate-950">
                      <CameraOff className="h-3 w-3" /> Camera Off
                    </span>
                  )}
                </div>
              )}

              {/* Prominent Live Incoming Gesture Translation Subtitle Banner */}
              {latestIncomingGesture && incomingDisplaySentence && (
                <div
                  aria-live="polite"
                  className="absolute inset-x-4 bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/50 bg-[#060d1b]/90 px-4 py-3 shadow-2xl backdrop-blur-md"
                >
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                      {latestIncomingGesture.sender_name} signed ({latestIncomingGesture.gesture_name}) •{' '}
                      {(latestIncomingGesture.source_language || 'en').toUpperCase()} →{' '}
                      {selectedLanguage.toUpperCase()}
                    </p>
                    <p className="text-lg font-bold text-white sm:text-xl">
                      {incomingDisplaySentence}
                    </p>
                    {(latestIncomingGesture.original_text || latestIncomingGesture.canonical_text) && (
                      <p className="text-xs text-slate-300">
                        Original ({(latestIncomingGesture.source_language || 'en').toUpperCase()}):{' '}
                        {latestIncomingGesture.original_text || latestIncomingGesture.canonical_text}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void speaker.speak(incomingDisplaySentence, selectedLanguage)}
                    aria-label="Speak incoming gesture message"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Speak
                  </button>
                </div>
              )}
            </div>

            {/* Local Video + Live Hand Landmarks Tile */}
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-slate-800 bg-[#040914]">
              <video
                ref={gestureRecognizer.videoRef}
                autoPlay
                playsInline
                muted
                aria-label="Local camera preview"
                className="h-full w-full -scale-x-100 object-contain"
              />
              <canvas
                ref={gestureRecognizer.overlayCanvasRef}
                className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-contain"
              />
              {(!localStream || !cameraEnabled) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#060d1b]/90 text-xs text-slate-400">
                  <CameraOff className="mb-1.5 h-6 w-6 text-slate-500" />
                  <span>{cameraEnabled ? 'No local camera feed' : 'Your camera is off'}</span>
                </div>
              )}
              <div className="absolute left-2.5 top-2.5 flex items-center gap-2">
                <span className="rounded-full border border-slate-700 bg-[#060d1b]/85 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  You ({selectedLanguage.toUpperCase()})
                </span>
                {gestureCamEnabled && cameraEnabled && gestureRecognizer.detection.gestureName && (
                  <span className="rounded-full border border-cyan-400/40 bg-cyan-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-200">
                    {gestureRecognizer.detection.gestureName}
                  </span>
                )}
              </div>
            </div>

            {/* In-Call Gesture Controls Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#0b162c] p-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                    <Hand className="h-4 w-4" />
                    In-Call Sign Recognition
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {gestureCamEnabled ? 'Active' : 'Paused'}
                  </span>
                </div>

                <p className="text-sm font-medium text-white">
                  {gestureCamEnabled
                    ? gestureRecognizer.detection.statusMessage
                    : 'Turn on Sign Detection to perform gestures during the call.'}
                </p>

                {gestureCamEnabled && gestureRecognizer.detection.sentence && (
                  <p className="text-xs text-cyan-300">
                    Detected: <strong>{gestureRecognizer.detection.sentence}</strong>
                    {typeof gestureRecognizer.detection.confidence === 'number'
                      ? ` (${Math.round(gestureRecognizer.detection.confidence * 100)}%)`
                      : ''}
                  </p>
                )}

                {gestureCamEnabled && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-cyan-400 transition-all"
                      style={{
                        width: `${Math.round(
                          (gestureRecognizer.stabilityProgress.count /
                            gestureRecognizer.stabilityProgress.threshold) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoSendGestures}
                    onChange={(e) => setAutoSendGestures(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Auto-send gestures
                </label>

                <button
                  type="button"
                  onClick={gestureRecognizer.confirmManualGesture}
                  disabled={!gestureRecognizer.detection.gestureKey}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  Confirm &amp; Send
                </button>
              </div>
            </div>
          </div>

          {/* Zoom-like Control Dock */}
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-slate-800 bg-[#0b162c] px-4 py-3">
            <button
              type="button"
              onClick={toggleMic}
              aria-label={micEnabled ? 'Turn microphone off' : 'Turn microphone on'}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                micEnabled
                  ? 'border border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                  : 'border border-rose-500/40 bg-rose-500/20 text-rose-200'
              }`}
            >
              {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
              {micEnabled ? 'Mic On' : 'Mic Off'}
            </button>

            <button
              type="button"
              onClick={toggleCamera}
              aria-label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                cameraEnabled
                  ? 'border border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                  : 'border border-rose-500/40 bg-rose-500/20 text-rose-200'
              }`}
            >
              {cameraEnabled ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
              {cameraEnabled ? 'Camera On' : 'Camera Off'}
            </button>

            <button
              type="button"
              onClick={() => setGestureCamEnabled((s) => !s)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                gestureCamEnabled
                  ? 'border border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                  : 'border border-slate-700 bg-slate-800 text-slate-300'
              }`}
            >
              <Hand className="h-4 w-4" />
              {gestureCamEnabled ? 'Sign Cam ON' : 'Sign Cam OFF'}
            </button>

            <button
              type="button"
              onClick={() => (stt.isListening ? stt.stopListening() : stt.startListening())}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                stt.isListening
                  ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                  : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {stt.isListening ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
              {stt.isListening ? 'Captions ON' : 'Captions OFF'}
            </button>

            <LanguageSelector
              id="call-language-select"
              label="Receive Language"
              compact
              value={selectedLanguage}
              onChange={handleLanguageChange}
            />

            <button
              type="button"
              onClick={handleEndCall}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-rose-600/20 transition hover:bg-rose-500"
            >
              <PhoneOff className="h-4 w-4" />
              End Call
            </button>
          </div>
        </div>

        {/* Right Column: Real-Time Gesture Feed, Captions & Chat (4 cols) */}
        <aside className="flex h-[560px] flex-col justify-between rounded-2xl border border-slate-800 bg-[#0b162c] p-4 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-bold text-white">Live Messages &amp; Gestures</h2>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={autoSpeakIncoming}
                onChange={(e) => setAutoSpeakIncoming(e.target.checked)}
                className="accent-cyan-400"
              />
              Auto-speak
            </label>
          </div>

          <div className="my-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                Perform a sign gesture, dictate a speech caption, or send a chat message to test
                real-time sharing.
              </p>
            ) : (
              messages.map((msg) => {
                if (msg.type === 'system') {
                  return (
                    <div
                      key={msg.id}
                      className="rounded-lg bg-slate-800/50 px-3 py-1.5 text-center text-[11px] text-slate-400"
                    >
                      {msg.text}
                    </div>
                  )
                }

                const isOutgoing = msg.direction === 'outgoing'
                const isGesture = msg.type === 'gesture_message'
                const originalText = msg.original_text || msg.canonical_text || msg.text
                const srcLang = (msg.source_language || 'en').toUpperCase()
                const displayText = isGesture
                  ? msg.translations?.[selectedLanguage] || originalText
                  : msg.translations?.[selectedLanguage] || msg.text

                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-3 text-sm ${
                      isGesture
                        ? 'border-cyan-400/35 bg-cyan-500/10'
                        : isOutgoing
                        ? 'border-slate-700 bg-[#0d1d3a]'
                        : 'border-slate-800 bg-[#081123]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-cyan-300">
                        {msg.sender_name}
                        {isGesture ? ` • ${msg.gesture_name}` : msg.kind === 'caption' ? ' • Caption' : ''}
                      </span>
                      <span className="text-slate-500">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="font-medium text-white">{displayText}</p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      {originalText ? (
                        <span className="text-[10px] text-slate-400">
                          Original ({srcLang}): {originalText}
                        </span>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => void speaker.speak(displayText, selectedLanguage)}
                        className="inline-flex shrink-0 items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200"
                      >
                        <Volume2 className="h-3 w-3" />
                        Speak
                      </button>
                    </div>
                  </div>
                )
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Speech Captions & Chat Composer */}
          <div className="space-y-2 border-t border-slate-800 pt-3">
            {(stt.isListening || stt.interimTranscript || stt.error) && (
              <div className="rounded-lg border border-slate-700 bg-[#081123] px-3 py-2 text-[11px]">
                {stt.error ? (
                  <span className="text-amber-300">{stt.error}</span>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-cyan-300">
                      {stt.interimTranscript
                        ? `Caption: ${stt.interimTranscript}`
                        : 'Listening for speech captions...'}
                    </span>
                    <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-slate-400">
                      <input
                        type="checkbox"
                        checked={autoSendCaptions}
                        onChange={(e) => setAutoSendCaptions(e.target.checked)}
                        className="accent-cyan-400"
                      />
                      Auto-send
                    </label>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                aria-label="Meeting chat message"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type a message or caption..."
                className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#060d1b] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send chat message"
                className="inline-flex items-center justify-center rounded-xl bg-cyan-500 px-3.5 py-2 text-slate-950 transition hover:bg-cyan-400"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  )
}
