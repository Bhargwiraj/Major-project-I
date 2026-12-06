import { useMemo, useState } from 'react'
import { Download, History, Search, Trash2, Volume2 } from 'lucide-react'
import { useAppContext } from '../context/AppContext'
import { useSpeaker } from '../hooks/useSpeaker'
import StatusBadge from '../components/StatusBadge'

const TYPE_FILTERS = [
  { key: 'all', label: 'All Events' },
  { key: 'gesture', label: 'Gestures' },
  { key: 'translation', label: 'Translations' },
  { key: 'speech', label: 'Speech Captions' },
  { key: 'call', label: 'Video Call' },
]

export default function HistoryPage() {
  const { history, clearHistory, selectedLanguage, backendStatus } = useAppContext()
  const speaker = useSpeaker({
    initialLanguage: selectedLanguage,
    backendTtsEnabled: backendStatus.online ? backendStatus.backendTtsReady !== false : true,
  })
  const [filterType, setFilterType] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return history.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false
      if (!q) return true
      return (
        item.text?.toLowerCase().includes(q) ||
        item.translatedText?.toLowerCase().includes(q) ||
        item.gestureName?.toLowerCase().includes(q) ||
        item.participant?.toLowerCase().includes(q)
      )
    })
  }, [filterType, history, searchQuery])

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(history, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `signbridge-history-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white sm:text-3xl">Communication History</h1>
          <p className="mt-1 text-sm text-slate-400">
            Timeline of recognized gestures, translations, speech captions, and video meeting
            messages.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={history.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-40"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={clearHistory}
            disabled={history.length === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear History
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#0b162c] p-4">
        <div className="flex flex-wrap gap-2">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilterType(f.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filterType === f.key
                  ? 'bg-cyan-500 text-slate-950'
                  : 'border border-slate-700 bg-[#081123] text-slate-300 hover:border-cyan-400/50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            aria-label="Search communication history"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search phrases or gestures..."
            className="w-full rounded-xl border border-slate-700 bg-[#060d1b] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      {/* History List */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-[#0b162c] p-12 text-center">
          <History className="mb-3 h-10 w-10 text-slate-500" aria-hidden="true" />
          <p className="text-base font-semibold text-white">No history records found</p>
          <p className="mt-1 text-sm text-slate-400">
            Recognize gestures, translate phrases, or send messages during a video call to build
            your log.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0b162c] p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone="cyan" dot={false}>
                    {item.type.toUpperCase()}
                  </StatusBadge>
                  {item.gestureName && (
                    <span className="text-xs font-semibold text-slate-300">
                      {item.gestureName}
                    </span>
                  )}
                  {typeof item.confidence === 'number' && (
                    <span className="font-mono text-xs text-emerald-300">
                      {Math.round(item.confidence * 100)}%
                    </span>
                  )}
                  {item.roomId && (
                    <span className="font-mono text-xs text-slate-400">Room {item.roomId}</span>
                  )}
                  {item.participant && (
                    <span className="text-xs text-slate-400">• {item.participant}</span>
                  )}
                </div>

                <p className="text-base font-semibold text-white">
                  {item.translatedText || item.text}
                </p>
                {item.text && item.translatedText && item.text !== item.translatedText && (
                  <p className="text-xs text-slate-400">Source: {item.text}</p>
                )}
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400">
                  {new Date(item.timestamp).toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void speaker.speak(
                      item.translatedText || item.text,
                      item.language || selectedLanguage
                    )
                  }
                  aria-label="Speak history item"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Speak
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
