import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  Camera,
  History,
  Info,
  Languages,
  Server,
  Video,
} from 'lucide-react'
import { useAppContext } from '../context/AppContext'
import { getLanguageMeta } from '../constants/languages'
import StatusBadge from '../components/StatusBadge'

const FEATURE_CARDS = [
  {
    to: '/recognize',
    title: 'Gesture Recognition',
    desc: 'Start your webcam, track 1 or 2 hands via MediaPipe landmarks (15 gestures + 65 phrases), and translate live.',
    icon: Camera,
    accent: 'from-cyan-500/20 to-sky-500/5 border-cyan-500/30',
    cta: 'Open Camera Studio',
  },
  {
    to: '/translate',
    title: 'Translation & Speech',
    desc: 'Translate 6 ways across English, Hindi, and Spanish (From → To) with Swap, Copy, Text-to-Speech, and Speech-to-Text.',
    icon: Languages,
    accent: 'from-indigo-500/20 to-blue-500/5 border-indigo-400/30',
    cta: 'Open Translator',
  },
  {
    to: '/meeting',
    title: 'Video Meeting (1-to-1)',
    desc: 'Create or join a meeting room with WebRTC peer video, real-time chat, captions, and gesture sharing.',
    icon: Video,
    accent: 'from-emerald-500/20 to-teal-500/5 border-emerald-400/30',
    cta: 'Start or Join Call',
  },
  {
    to: '/history',
    title: 'Communication History',
    desc: 'Review, filter, speak, and export recognized gestures, translations, captions, and call logs.',
    icon: History,
    accent: 'from-amber-500/15 to-orange-500/5 border-amber-400/30',
    cta: 'View History',
  },
  {
    to: '/about',
    title: 'About & Exam Guide',
    desc: 'Explore SignBridge architecture, STUN/TURN production notes, and the live examiner walkthrough.',
    icon: Info,
    accent: 'from-slate-600/20 to-slate-800/10 border-slate-600/40',
    cta: 'Read Documentation',
  },
]

export default function DashboardPage() {
  const { selectedLanguage, history, backendStatus, activeRoomId } = useAppContext()
  const langMeta = getLanguageMeta(selectedLanguage)

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">SignBridge Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Central hub for sign gesture detection, multilingual translation, speech tools, and
            video meetings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={backendStatus.online ? 'success' : 'danger'}>
            {backendStatus.online ? 'FastAPI Online' : 'FastAPI Offline'}
          </StatusBadge>
          <StatusBadge
            tone={
              backendStatus.mediapipeReady || backendStatus.online ? 'cyan' : 'warning'
            }
          >
            {backendStatus.mediapipeReady
              ? 'MediaPipe HandLandmarker Ready'
              : backendStatus.online
              ? 'Browser MediaPipe WASM Ready'
              : 'Detector Pending'}
          </StatusBadge>
        </div>
      </div>

      {/* Live Metrics Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-[#0b162c] p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-400">
            <span>Backend Engine</span>
            <Server className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-bold text-white">
            {backendStatus.online ? 'Connected' : 'Disconnected'}
          </p>
          <p className="mt-1 text-xs text-slate-400">{backendStatus.detail}</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b162c] p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-400">
            <span>Active Language</span>
            <Languages className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-bold text-white">
            {langMeta.label} ({langMeta.nativeLabel})
          </p>
          <p className="mt-1 text-xs text-slate-400">Switchable anytime in the top bar</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b162c] p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-400">
            <span>Logged Events</span>
            <Activity className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-bold text-white">{history.length}</p>
          <p className="mt-1 text-xs text-slate-400">Saved gestures, translations &amp; captions</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b162c] p-5">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-slate-400">
            <span>Meeting Rooms</span>
            <Video className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          </div>
          <p className="mt-2 text-xl font-bold text-white">
            {activeRoomId || `${backendStatus.activeRooms} Active`}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {activeRoomId ? 'Last joined room ID' : 'In-memory WebRTC signaling'}
          </p>
        </div>
      </div>

      {/* Feature Cards Grid */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {FEATURE_CARDS.map(({ to, title, desc, icon: Icon, accent, cta }) => (
          <Link
            key={to}
            to={to}
            className={`group flex flex-col justify-between rounded-2xl border bg-gradient-to-br p-6 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-cyan-950/30 ${accent}`}
          >
            <div>
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#081226] text-cyan-300 ring-1 ring-white/10">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-lg font-bold text-white">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{desc}</p>
            </div>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-300 group-hover:text-cyan-200">
              <span>{cta}</span>
              <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </Link>
        ))}
      </div>

      {/* Recent Communication Activity */}
      <section className="rounded-2xl border border-slate-800 bg-[#0b162c] p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Recent Activity</h2>
          <Link to="/history" className="text-xs font-semibold text-cyan-400 hover:text-cyan-300">
            View Full History →
          </Link>
        </div>
        {history.length === 0 ? (
          <p className="text-sm text-slate-400">
            No communication activity recorded yet. Start by recognizing a gesture or translating a
            sentence.
          </p>
        ) : (
          <div className="divide-y divide-slate-800">
            {history.slice(0, 5).map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <span className="mr-2 rounded bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase text-cyan-300">
                    {item.type}
                  </span>
                  <span className="text-sm font-medium text-white">
                    {item.translatedText || item.text}
                  </span>
                </div>
                <span className="text-xs text-slate-400">
                  {new Date(item.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
