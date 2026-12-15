import { Gauge, Sparkles, TrendingUp } from 'lucide-react'
import { Ring, TONE_COLORS } from '../ui/Ring.jsx'
import { displayScore, scoreTone } from '../../domain/scoring.js'
import { vibeOutcome } from '../../data/vibe.js'
import { CRITERION_META } from './CriterionSlider.jsx'
import { cn } from '../../lib/utils.js'

// Средний балл — это среднее четырёх критериев, итог = средний балл × вайб.
// Вайб 1.0–1.5 — личный бонус: 1.0 — без бонуса (итог равен среднему),
// 1.5 — +50 %. Выше 10 итог не поднимается.
export function ScorePanel({ values, avgScore, finalScore }) {
  const percent = Math.round((finalScore / 10) * 100)
  const tone = scoreTone(finalScore)
  const cap = avgScore * Number(values.vibe) > 10

  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-white/[0.05] to-transparent light:from-white/70">
      <div className="relative flex flex-col items-center gap-4 px-5 pb-4 pt-6 text-center">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-60"
          style={{ background: 'radial-gradient(60% 90% at 50% 0%, var(--glow-1), transparent 70%)' }}
        />
        <div className="eyebrow relative">Итоговая оценка</div>
        <Ring value={finalScore} max={10} size={158} stroke={9} tone={tone} className="relative">
          <div className="text-center">
            <div className="font-display text-[2.6rem] font-extrabold leading-none tabular-nums" style={{ color: TONE_COLORS[tone] }}>
              {displayScore(finalScore)}
            </div>
            <div className="mt-1 text-[0.66rem] font-medium uppercase tracking-[0.18em] text-faint">из 10</div>
          </div>
        </Ring>
        <div className="relative flex items-center gap-2">
          <span className="rounded-full px-2.5 py-1 font-display text-[0.78rem] font-bold tabular-nums"
            style={{ color: TONE_COLORS[tone], background: `color-mix(in srgb, ${TONE_COLORS[tone]} 12%, transparent)` }}>
            {percent}%
          </span>
          <span className="rounded-full border border-line px-2.5 py-1 text-[0.7rem] text-muted">
            Средний {displayScore(avgScore)}
          </span>
        </div>
        {cap ? (
          <p className="relative text-[0.66rem] text-amber">Ограничение: итог не может быть выше 10</p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-px border-t border-line bg-line">
        {Object.entries(CRITERION_META).map(([key, meta]) => (
          <div key={key} className="bg-bg-soft/40 px-3.5 py-2.5 light:bg-white/60">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.68rem] text-muted">{meta.label}</span>
              <span className="font-display text-[0.82rem] font-bold tabular-nums" style={{ color: meta.color }}>
                {displayScore(values[key])}
              </span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/8">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${Number(values[key]) * 10}%`, background: meta.color }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-line px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[0.7rem] text-muted">
            <Sparkles size={13} className="text-[#f0a94a]" />
            Вайб ×{Number(values.vibe).toFixed(1)}
            <span className="text-faint">из 1.5 · ставка</span>
          </span>
          <span className="rounded-full px-2 py-0.5 text-[0.62rem] tabular-nums" style={{ background: 'color-mix(in srgb, #f0a94a 12%, transparent)', color: '#f0a94a' }}>
            ×{Number(values.vibe).toFixed(1)}
          </span>
        </div>
        <p className="mt-1 flex items-start gap-1 text-[0.66rem] leading-snug text-faint">
          <TrendingUp size={11} className="mt-0.5 shrink-0" />
          {vibeOutcome(values.vibe)}
        </p>
      </div>
    </div>
  )
}

export function ScoreMiniStat({ label, value, icon: Icon, accent }) {
  return (
    <div className="card-quiet flex items-center gap-2.5 p-3">
      <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${accent || 'var(--brand)'} 14%, transparent)`, color: accent || 'var(--brand)' }}>
        {Icon ? <Icon size={15} /> : <Gauge size={15} />}
      </span>
      <div className="min-w-0">
        <div className="font-display text-[0.95rem] font-bold tabular-nums">{value}</div>
        <div className="truncate text-[0.64rem] text-faint">{label}</div>
      </div>
    </div>
  )
}
