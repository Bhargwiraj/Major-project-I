export default function StatusBadge({ tone = 'neutral', dot = true, children }) {
  const styles = {
    success: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300',
    cyan: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-300',
    warning: 'border-amber-400/30 bg-amber-500/10 text-amber-300',
    danger: 'border-rose-400/30 bg-rose-500/10 text-rose-300',
    neutral: 'border-slate-600/50 bg-slate-800/70 text-slate-300',
  }

  const dotColors = {
    success: 'bg-emerald-400',
    cyan: 'bg-cyan-400',
    warning: 'bg-amber-400',
    danger: 'bg-rose-400',
    neutral: 'bg-slate-400',
  }

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
        styles[tone] || styles.neutral
      }`}
    >
      {dot && (
        <span
          className={`h-2 w-2 rounded-full ${dotColors[tone] || dotColors.neutral}`}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  )
}
