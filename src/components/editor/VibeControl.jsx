import { Sparkles } from 'lucide-react'
import { VIBE_MAX, VIBE_MIN, coefficientOf, vibeOutcome } from '../../data/vibe.js'

// На ползунке лежит коэффициент 1.0–1.5 (он и хранится в записи), но
// пользователь думает «ставками» 1.0–2.0, как в старой версии. Кнопки ставок
// пересчитывают их формулой round((ставка × 10) // 2 / 10 + 0.5, 1).
const BETS = ['1.0', '1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '2.0']



export function VibeControl({ value, onChange }) {
  const vibe = Number(value)
  const fill = ((vibe - VIBE_MIN) / (VIBE_MAX - VIBE_MIN)) * 100
  const step = (delta) => {
    const next = Math.min(VIBE_MAX, Math.max(VIBE_MIN, Math.round((vibe + delta) * 10) / 10))
    onChange(Number(next.toFixed(1)))
  }

  return (
    <div className="rounded-2xl border border-line bg-black/[0.12] p-3.5 light:bg-white/50">
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: 'color-mix(in srgb, #f0a94a 16%, transparent)', color: '#f0a94a' }}>
            <Sparkles size={15} />
          </span>
          <div>
            <div className="font-display text-[0.86rem] font-bold">Вайб-коэффициент</div>
            <div className="text-[0.68rem] text-faint">Личный бонус: от ×1.0 до ×1.5 к среднему баллу, оценку не понижает</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => step(-0.1)} className="grid h-7 w-7 place-items-center rounded-lg border border-line text-muted transition hover:bg-white/8 hover:text-ink" aria-label="Уменьшить вайб">−</button>
          <span className="min-w-[2.6rem] text-center font-display text-lg font-extrabold tabular-nums" style={{ color: '#f0a94a' }}>
            ×{vibe.toFixed(1)}
          </span>
          <button type="button" onClick={() => step(0.1)} className="grid h-7 w-7 place-items-center rounded-lg border border-line text-muted transition hover:bg-white/8 hover:text-ink" aria-label="Увеличить вайб">+</button>
        </div>
      </div>
      <input
        type="range"
        min={VIBE_MIN}
        max={VIBE_MAX}
        step={0.1}
        value={vibe}
        onChange={(event) => onChange(Number(Number(event.target.value).toFixed(1)))}
        className="range range-vibe"
        style={{ '--fill': `${fill}%` }}
        aria-label="Вайб-коэффициент"
      />
      <div className="mt-1 flex justify-between text-[0.6rem] text-faint">
        <span>×1.0 · без бонуса</span>
        <span>×1.3 · заметный плюс</span>
        <span>×1.5 · максимальный бонус</span>
      </div>
      <p className="mt-2 min-h-[1.1rem] text-center text-[0.7rem] font-medium text-muted" aria-live="polite">
        {vibeOutcome(vibe)}
      </p>
      <div className="mt-2 border-t border-line pt-2">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[0.6rem] uppercase tracking-wider text-faint">Ставка 1.0–2.0 → коэффициент</span>
          <span className="text-[0.6rem] text-faint">это пересчёт старых записей</span>
        </div>
        <div className="flex flex-wrap justify-center gap-1">
          {BETS.map((bet) => {
            const mapped = coefficientOf(bet)
            const active = Number(mapped.toFixed(1)) === Number(vibe.toFixed(1))
            return (
              <button
                key={bet}
                type="button"
                onClick={() => onChange(mapped)}
                title={`${bet} → ×${mapped.toFixed(1)}`}
                className={`rounded-md px-1.5 py-0.5 text-[0.62rem] tabular-nums transition-colors ${
                  active ? 'bg-[#f0a94a]/20 font-bold text-[#f0a94a]' : 'text-faint hover:bg-white/6 hover:text-muted'
                }`}
              >
                {bet}
              </button>
            )
          })}
        </div>
      </div>
      <p className="mt-2 text-center text-[0.6rem] leading-snug text-faint">
        Коэффициент = <span className="tabular-nums">round((ставка × 10) // 2 / 10 + 0.5, 1)</span>
      </p>
    </div>
  )
}
