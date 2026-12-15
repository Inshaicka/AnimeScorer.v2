import { useEffect, useRef, useState } from 'react'
import { PenLine, Play, RefreshCcw } from 'lucide-react'
import { cn } from '../../lib/utils.js'

export const BOOKMARK_META = {
  rescore: { label: 'Пересмотреть оценку', short: 'Пересмотр оценки', Icon: RefreshCcw, color: 'var(--amber)', cls: 'bookmark-amber' },
  rewatch: { label: 'Пересмотреть', short: 'Пересмотр', Icon: Play, color: 'var(--sky)', cls: 'bookmark-sky' },
  essay: { label: 'Написать эссе', short: 'Эссе', Icon: PenLine, color: 'var(--brand)', cls: 'bookmark-violet' },
}

export const BOOKMARK_ORDER = ['rescore', 'rewatch', 'essay']

export function BookmarkButtons({ value, onChange, size = 'md', showLabels = false }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Быстрые закладки">
      {BOOKMARK_ORDER.map((key) => {
        const meta = BOOKMARK_META[key]
        const active = value === key
        const Icon = meta.Icon
        return (
          <button
            key={key}
            type="button"
            title={active ? `${meta.label} — снять` : meta.label}
            aria-label={meta.label}
            aria-pressed={active}
            onClick={(event) => {
              event.stopPropagation()
              onChange(active ? null : key)
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg font-medium transition-all duration-200',
              size === 'sm' ? 'h-6 w-6 justify-center' : 'btn !px-2 !py-1 text-[0.64rem]',
              active
                ? 'text-ink shadow-[inset_0_0_0_1px_currentColor]'
                : 'text-faint hover:text-muted',
            )}
            style={active ? { color: meta.color, background: `color-mix(in srgb, ${meta.color} 14%, transparent)` } : undefined}
          >
            <Icon size={size === 'sm' ? 12 : 12} strokeWidth={active ? 2.6 : 2} />
            {showLabels ? <span className="hidden sm:inline">{meta.short}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

export function BookmarkPill({ value }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [open])
  if (!value || !BOOKMARK_META[value]) return null
  const meta = BOOKMARK_META[value]
  const Icon = meta.Icon
  return (
    <span
      ref={ref}
      title={meta.label}
      onClick={(event) => { event.stopPropagation(); setOpen((v) => !v) }}
      className="pointer-events-none inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.58rem] font-bold uppercase tracking-wide"
      style={{ color: meta.color, background: `color-mix(in srgb, ${meta.color} 16%, transparent)` }}
    >
      <Icon size={9} strokeWidth={2.8} />
      {meta.short}
    </span>
  )
}
