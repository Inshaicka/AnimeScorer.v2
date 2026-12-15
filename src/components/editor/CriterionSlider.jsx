import { useId } from 'react'
import { CRITERIA_GUIDE } from '../../data/criteria.js'
import { cn } from '../../lib/utils.js'

export const CRITERION_META = {
  story: { label: 'Сюжет', color: 'var(--sky)', icon: 'BookOpenText', short: 'Сюжет' },
  chars: { label: 'Персонажи', color: 'var(--mint)', icon: 'UsersRound', short: 'Люди' },
  anim: { label: 'Анимация', color: 'var(--brand)', icon: 'Clapperboard', short: 'Анимация' },
  idea: { label: 'Идея', color: 'var(--amber)', icon: 'Lightbulb', short: 'Идея' },
}

export const CRITERION_HINTS = {
  story: { top: 'Безупречная логика, идеальный темп', mid: 'Формульность, функция развлечения', low: 'Полное отсутствие логики' },
  chars: { top: 'Сложная психология, эволюция', mid: 'Выполняют роли, развитие минимально', low: 'Невыносимые, раздражают' },
  anim: { top: 'Анимация как инструмент выражения', mid: 'Функционально, экономят на фонах', low: 'Технически несостоятельно' },
  idea: { top: 'Глубокая оригинальная идея', mid: 'Тема на развлекательном уровне', low: 'Эклектика, нет смыслового стержня' },
}

const BUCKETS = [
  { test: (v) => v === 10, score: '10' },
  { test: (v) => v >= 8, score: '8-9' },
  { test: (v) => v >= 6, score: '6-7' },
  { test: (v) => v === 5, score: '5' },
  { test: (v) => v >= 3, score: '3-4' },
  { test: () => true, score: '1-2' },
]

export function criterionLevel(key, value) {
  const guide = CRITERIA_GUIDE.find((entry) => entry.id === key)
  if (!guide) return null
  const bucket = BUCKETS.find((item) => item.test(Number(value)))
  return guide.levels.find((level) => level.score === bucket?.score) || null
}

export function CriterionSlider({ criterionKey, value, onChange, icon: Icon, disabled = false }) {
  const id = useId()
  const meta = CRITERION_META[criterionKey]
  const hints = CRITERION_HINTS[criterionKey]
  const level = criterionLevel(criterionKey, value)
  const fill = ((Number(value) - 1) / 9) * 100

  return (
    <div className="group rounded-2xl border border-line bg-black/[0.12] p-3.5 transition-colors duration-200 hover:border-line-strong light:bg-white/50">
      <div className="mb-2.5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
            style={{ background: `color-mix(in srgb, ${meta.color} 16%, transparent)`, color: meta.color }}
          >
            {Icon ? <Icon size={15} /> : null}
          </span>
          <div className="min-w-0">
            <label htmlFor={id} className="block font-display text-[0.86rem] font-bold">{meta.label}</label>
            <div className="truncate text-[0.68rem] text-faint">
              {level ? `${level.score} · ${level.name}` : '—'}
            </div>
          </div>
        </div>
        <input
          type="number"
          min={1}
          max={10}
          value={value}
          disabled={disabled}
          onChange={(event) => {
            const next = Math.min(10, Math.max(1, Math.round(Number(event.target.value) || 1)))
            onChange(next)
          }}
          aria-label={`${meta.label}: балл`}
          className="h-9 w-12 shrink-0 rounded-lg border border-line bg-bg-soft/70 text-center font-display text-lg font-extrabold tabular-nums outline-none focus:border-brand/60"
          style={{ color: meta.color }}
        />
      </div>
      <input
        id={id}
        type="range"
        min={1}
        max={10}
        step={1}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="range"
        style={{ '--range-color': meta.color, '--fill': `${fill}%` }}
      />
      <div className="mt-2 grid grid-cols-3 gap-1.5 text-[0.6rem] leading-tight text-faint">
        <div><span className="font-bold" style={{ color: meta.color }}>10</span> {hints.top}</div>
        <div className="text-center"><span className="font-bold text-muted">5</span> {hints.mid}</div>
        <div className="text-right"><span className="font-bold text-muted">1</span> {hints.low}</div>
      </div>
    </div>
  )
}
