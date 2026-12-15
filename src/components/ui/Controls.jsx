import { cn } from '../../lib/utils.js'

const SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-11 w-11 text-base',
}

export function IconButton({ icon: Icon, label, className, size = 'md', variant = 'ghost', ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('btn', `btn-${variant}`, SIZES[size], '!p-0', className)}
      {...props}
    >
      <Icon size={size === 'lg' ? 19 : size === 'sm' ? 14 : 17} />
    </button>
  )
}

export function Stepper({ value, min = 0, max = 20, onChange, label }) {
  const set = (next) => onChange(Math.min(max, Math.max(min, next)))
  return (
    <div className="flex items-center gap-1.5">
      <IconButton icon={MinusIcon} label={`Уменьшить ${label || ''}`.trim()} size="sm"
        variant="soft" onClick={() => set(Number(value) - 1)} disabled={Number(value) <= min} />
      <div className="min-w-[2.2rem] text-center font-display text-sm font-bold tabular-nums">{Number(value) || 0}</div>
      <IconButton icon={PlusIcon} label={`Увеличить ${label || ''}`.trim()} size="sm"
        variant="soft" onClick={() => set(Number(value) + 1)} disabled={Number(value) >= max} />
    </div>
  )
}

function MinusIcon(props) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" {...props}>
      <path d="M5 12h14" />
    </svg>
  )
}
function PlusIcon(props) {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" {...props}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function SegmentedControl({ options, value, onChange, className, size = 'md' }) {
  return (
    <div className={cn('inline-flex rounded-xl border border-line bg-black/15 p-0.5 light:bg-white/50', className)}>
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-[0.6rem] font-medium transition-all duration-200',
              size === 'sm' ? 'px-2.5 py-1 text-[0.72rem]' : 'px-3 py-1.5 text-[0.8rem]',
              active
                ? 'bg-brand/18 text-ink shadow-[0_0_0_1px_color-mix(in_srgb,var(--brand)_35%,transparent)]'
                : 'text-muted hover:text-ink',
            )}
            aria-pressed={active}
            title={option.title}
          >
            {option.icon ? <option.icon size={size === 'sm' ? 13 : 15} /> : null}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-6 w-10 rounded-full border transition-colors duration-200',
        checked ? 'border-brand/60 bg-brand/60' : 'border-line-strong bg-black/25',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-all duration-200',
          checked ? 'left-[1.15rem]' : 'left-0.5',
        )}
        style={{ height: 18, width: 18 }}
      />
    </button>
  )
}
