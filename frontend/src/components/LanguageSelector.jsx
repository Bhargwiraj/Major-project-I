import { Languages } from 'lucide-react'
import { SUPPORTED_LANGUAGES } from '../constants/languages'

export default function LanguageSelector({
  value,
  onChange,
  id = 'language-select',
  label = 'Language',
  compact = false,
  includeAutoDetect = false,
}) {
  return (
    <div className={compact ? 'inline-flex items-center gap-2' : 'flex flex-col gap-1.5'}>
      {!compact && (
        <label htmlFor={id} className="text-xs font-medium uppercase tracking-wider text-slate-400">
          {label}
        </label>
      )}
      <div className="relative inline-flex items-center">
        <Languages
          className="pointer-events-none absolute left-3 h-4 w-4 text-cyan-400"
          aria-hidden="true"
        />
        <select
          id={id}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none rounded-lg border border-cyan-500/30 bg-[#0b162c] py-2 pl-9 pr-8 text-sm font-medium text-white shadow-sm transition hover:border-cyan-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
        >
          {includeAutoDetect && (
            <option value="auto" className="bg-[#0b162c] text-cyan-300">
              Auto Detect (Text)
            </option>
          )}
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code} className="bg-[#0b162c] text-white">
              {lang.label} ({lang.nativeLabel})
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-2.5 text-xs text-cyan-300" aria-hidden="true">
          ▾
        </span>
      </div>
    </div>
  )
}
