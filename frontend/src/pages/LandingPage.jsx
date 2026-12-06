import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Globe,
  LayoutDashboard,
  Mic,
  ShieldCheck,
  Video,
} from 'lucide-react'
import { DEMO_GESTURES } from '../constants/gestures'
import { useAppContext } from '../context/AppContext'
import StatusBadge from '../components/StatusBadge'

export default function LandingPage() {
  const { selectedLanguage } = useAppContext()

  return (
    <div className="space-y-12 pb-10">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-cyan-500/20 bg-gradient-to-br from-[#0b1833] via-[#081226] to-[#060d1b] p-8 shadow-2xl sm:p-12">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative max-w-3xl space-y-6">
          <StatusBadge tone="cyan">
            MCA Final-Year Project • MediaPipe + FastAPI + WebRTC
          </StatusBadge>

          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Bridge Every Conversation with{' '}
            <span className="bg-gradient-to-r from-cyan-300 to-sky-400 bg-clip-text text-transparent">
              Real-Time Sign, Speech &amp; Video
            </span>
          </h1>

          <p className="text-base leading-relaxed text-slate-300 sm:text-lg">
            SignBridge converts live webcam hand gestures into sentences using MediaPipe 21-point
            hand landmark detection, translates across English, Hindi, and Spanish, speaks aloud
            with Text-to-Speech, captures Speech-to-Text captions, and connects users in live
            one-to-one WebRTC video meetings.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/recognize"
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/25 transition hover:bg-cyan-400"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Start Gesture Recognition
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/meeting"
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-[#0d1f3f] px-5 py-3 text-sm font-semibold text-cyan-200 transition hover:border-cyan-300 hover:bg-[#11284f]"
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              Start Video Meeting
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/60 px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              Open Dashboard
            </Link>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Camera,
            title: 'MediaPipe Hand Landmarks',
            desc: 'Live OpenCV + MediaPipe 21-landmark geometry detection with stability filtering and cooldown.',
          },
          {
            icon: Globe,
            title: '3-Language Translation',
            desc: 'Instant verified translation across English, Hindi, and Spanish with immediate UI updates.',
          },
          {
            icon: Video,
            title: '1-to-1 WebRTC Video Call',
            desc: 'Peer-to-peer video and audio calling with WebSocket signaling and live translated gesture sharing.',
          },
          {
            icon: Mic,
            title: 'TTS & Live Captions',
            desc: 'Speak recognized sentences aloud and transcribe microphone speech into call captions.',
          },
        ].map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-2xl border border-slate-800 bg-[#0b162c] p-5 transition hover:border-cyan-500/35"
          >
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-white">{title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{desc}</p>
          </div>
        ))}
      </section>

      {/* Predefined Supported Gestures Showcase */}
      <section className="rounded-2xl border border-slate-800 bg-[#0b162c] p-6 sm:p-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">Supported Camera Gestures (15 Tested Poses)</h2>
            <p className="mt-1 text-sm text-slate-400">
              11 one-hand and 4 two-hand MediaPipe poses plus 65 categorized communication phrases
              across English, Hindi, and Spanish.
            </p>
          </div>
          <StatusBadge tone="neutral" dot={false}>
            Viewing: {selectedLanguage.toUpperCase()}
          </StatusBadge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DEMO_GESTURES.map((g) => (
            <div
              key={g.key}
              className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#081123] p-4"
            >
              <div className="flex items-start gap-3">
                <span className="text-3xl" role="img" aria-label={g.name}>
                  {g.emoji}
                </span>
                <div>
                  <h3 className="font-semibold text-white">{g.name}</h3>
                  <p className="text-xs text-slate-400">{g.shortCue}</p>
                </div>
              </div>
              <div className="mt-4 space-y-1 border-t border-slate-800 pt-3 text-sm">
                <p className="font-semibold text-cyan-300">
                  {g.translations[selectedLanguage]}
                </p>
                <p className="text-xs text-slate-400">
                  EN: {g.translations.en} • HI: {g.translations.hi} • ES: {g.translations.es}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex items-start gap-3 rounded-xl border border-cyan-500/20 bg-cyan-950/20 p-4 text-xs text-slate-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
          <p>
            <strong>Academic Scope Notice:</strong> SignBridge detects 15 distinct tested 1-hand and
            2-hand poses via real-time MediaPipe landmark geometry and provides 50 additional quick
            phrases across 6 categories. It does not falsely claim complete continuous Indian Sign
            Language (ISL) grammar coverage.
          </p>
        </div>
      </section>

      {/* Quick Demo Checklist */}
      <section className="rounded-2xl border border-slate-800 bg-[#0b162c] p-6">
        <h2 className="text-lg font-bold text-white">Ready for Live Examination Demo</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            'Live webcam landmark skeleton overlay',
            'Stability window + cooldown anti-spam',
            'Instant EN / HI / ES sentence switching',
            'Browser Text-to-Speech & Speech-to-Text',
            'Two-browser WebRTC 1-to-1 video calling',
            'Real-time translated gesture sharing in call',
          ].map((item) => (
            <div key={item} className="flex items-center gap-2.5 text-sm text-slate-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
