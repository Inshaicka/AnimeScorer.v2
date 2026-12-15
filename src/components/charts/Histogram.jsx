import { useEffect, useState } from 'react'
import { cn } from '../../lib/utils.js'

// Столбцы растут от базовой линии анимацией; подписи — под каждый балл.
export function Histogram({ buckets, color = 'var(--brand)' }) {
  const [mounted, setMounted] = useState(false)
  const signature = buckets.map((bucket) => bucket.count).join(',')
  useEffect(() => {
    setMounted(false)
    const raf = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(raf)
  }, [signature])
  const max = Math.max(1, ...buckets.map((bucket) => bucket.count))
  // Блокировка высоты через flex-контейнер: у столбца должна быть реальная высота,
  // иначе процентный height схлопывается до нуля.
  const pct = (bucket) => (mounted ? Math.max(bucket.count ? 6 : 2, (bucket.count / max) * 100) : 2)

  return (
    <div>
      <div className="flex h-40 items-stretch gap-1 sm:gap-1.5" role="img" aria-label="Распределение оценок">
        {buckets.map((bucket) => {
          const height = pct(bucket)
          return (
            <div key={bucket.score} className="group flex min-w-0 flex-1 flex-col justify-end gap-1">
              <span className={cn('text-center text-[0.62rem] font-semibold tabular-nums transition-opacity', bucket.count ? 'text-muted' : 'text-faint opacity-60')}>
                {bucket.count || '·'}
              </span>
              <div className="relative min-h-0 w-full flex-1 overflow-hidden rounded-md bg-white/[0.03] light:bg-black/[0.04]">
                <div
                  className="absolute inset-x-0 bottom-0 rounded-md transition-all duration-700 ease-out"
                  style={{
                    height: `${height}%`,
                    background: bucket.count
                      ? `linear-gradient(180deg, ${color}, color-mix(in srgb, ${color} 55%, transparent))`
                      : 'transparent',
                    opacity: bucket.count ? 0.9 : 0,
                    transitionDelay: `${bucket.score * 30}ms`,
                  }}
                />
              </div>
              <span className={cn('text-[0.6rem] tabular-nums', bucket.count ? 'font-bold text-ink' : 'text-faint')}>{bucket.score}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function GenreBars({ genres }) {
  const [mounted, setMounted] = useState(false)
  const signature = genres.map((genre) => `${genre.name}:${genre.count}`).join(',')
  useEffect(() => {
    setMounted(false)
    const raf = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(raf)
  }, [signature])
  const max = Math.max(1, ...genres.map((genre) => genre.count))
  if (!genres.length) return <p className="py-4 text-center text-[0.76rem] text-faint">—</p>
  return (
    <div className="space-y-2">
      {genres.map((genre, index) => (
        <div key={genre.name} className="group">
          <div className="mb-1 flex items-baseline justify-between gap-2 text-[0.72rem]">
            <span className="flex min-w-0 items-baseline gap-1.5">
              <span className="w-3 shrink-0 text-right font-display text-[0.62rem] font-bold tabular-nums text-faint">{index + 1}</span>
              <span className="truncate font-medium text-muted group-hover:text-ink">{genre.name}</span>
            </span>
            <span className="shrink-0 font-display text-[0.7rem] font-bold tabular-nums">{genre.count}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.04]">
            <div
              className="h-full rounded-full transition-all duration-700 ease-out"
              style={{
                width: mounted ? `${(genre.count / max) * 100}%` : '0%',
                background: 'linear-gradient(90deg, var(--brand-deep), var(--brand))',
                transitionDelay: `${index * 40}ms`,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
