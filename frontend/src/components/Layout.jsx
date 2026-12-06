import { useState } from 'react'
import { NavLink, Link } from 'react-router-dom'
import {
  Activity,
  Camera,
  History,
  Home,
  Info,
  Languages,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Video,
  X,
} from 'lucide-react'
import { useAppContext } from '../context/AppContext'
import LanguageSelector from './LanguageSelector'
import StatusBadge from './StatusBadge'

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/recognize', label: 'Gesture Recognition', icon: Camera },
  { to: '/translate', label: 'Translation & Speech', icon: Languages },
  { to: '/meeting', label: 'Video Meeting', icon: Video },
  { to: '/history', label: 'Communication History', icon: History },
  { to: '/about', label: 'About SignBridge', icon: Info },
]

export default function Layout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { selectedLanguage, setSelectedLanguage, backendStatus, refreshBackendHealth } =
    useAppContext()

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#081226] px-4 py-6">
      <div>
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="mb-8 flex items-center gap-3 px-2"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 text-slate-950 shadow-lg shadow-cyan-500/20">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-lg font-bold tracking-tight text-white">
              Sign<span className="text-cyan-400">Bridge</span>
            </span>
            <span className="block text-[11px] font-medium text-slate-400">
              AI Sign &amp; Video Platform
            </span>
          </div>
        </Link>

        <nav aria-label="Main navigation" className="space-y-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'border border-cyan-400/30 bg-cyan-500/15 text-cyan-300 shadow-sm'
                    : 'border border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0b1730] p-3.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            AI Backend
          </span>
          <button
            type="button"
            onClick={refreshBackendHealth}
            aria-label="Refresh backend status"
            className="rounded p-1 text-slate-400 transition hover:bg-slate-800 hover:text-cyan-300"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        {backendStatus.online ? (
          <StatusBadge tone={backendStatus.mediapipeReady ? 'success' : 'warning'}>
            {backendStatus.mediapipeReady ? 'MediaPipe Ready' : 'Backend Online'}
          </StatusBadge>
        ) : (
          <StatusBadge tone="danger">Backend Offline</StatusBadge>
        )}
        <p className="text-[11px] leading-relaxed text-slate-400">{backendStatus.detail}</p>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#060d1b] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-800/80 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 border-r border-slate-800 bg-[#081226]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-[#060d1b]/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-700 bg-[#0b162c] p-2 text-slate-200 hover:border-cyan-400/50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <span className="text-base font-bold text-white">
                Sign<span className="text-cyan-400">Bridge</span>
              </span>
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <StatusBadge tone={backendStatus.online ? 'cyan' : 'danger'}>
                {backendStatus.online
                  ? 'FastAPI + WebSocket Connected'
                  : 'FastAPI Disconnected (Start backend on :8000)'}
              </StatusBadge>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <LanguageSelector
              id="global-language-selector"
              label="Global Language"
              compact
              value={selectedLanguage}
              onChange={setSelectedLanguage}
            />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  )
}
