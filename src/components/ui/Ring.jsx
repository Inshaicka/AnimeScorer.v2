import { cn } from '../../lib/utils.js'

export const TONE_COLORS = {
  gold: '#f5c85c',
  mint: '#4ade80',
  sky: '#60a5fa',
  amber: '#fbbf24',
  rose: '#fb7185',
  muted: '#94a3b8',
  brand: '#a78bfa',
}

// Круговой прогресс: у оценки шкала 0–10, поэтому 8.5 — это 85 % окружности.
export function Ring({ value, max = 10, size = 96, stroke = 7, tone = 'brand', trackClass = 'text-white/10', children, className }) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const ratio = Math.max(0, Math.min(1, Number(value) / max || 0))
  const color = TONE_COLORS[tone] || TONE_COLORS.brand
  return (
    <div className={cn('relative inline-grid place-items-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className={trackClass} stroke="currentColor" />
        <circle
          cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} stroke={color}
          strokeLinecap="round" strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.22, 1, 0.36, 1), stroke 0.4s' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  )
}
