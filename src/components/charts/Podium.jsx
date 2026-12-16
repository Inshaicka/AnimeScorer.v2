import { ArrowUpRight, Sparkles } from 'lucide-react'
import { Poster } from '../ui/Poster.jsx'
import { displayScore } from '../../domain/scoring.js'
import { topArtKey } from '../../domain/topArt.js'
import monster from '../../assets/monster-stat.webp'
import frieren from '../../assets/frieren-stat.webp'
import steins from '../../assets/steins-stat.webp'
import april from '../../assets/your-lie-in-april-stat.webp'
import evangelion from '../../assets/evangelion-stat.webp'
import cyberpunk from '../../assets/cyberpunk-stat.webp'
import geass from '../../assets/code-geass-stat.webp'
import mob from '../../assets/mob-psycho-100-stat.webp'
import hunter from '../../assets/hunter-x-hunter-stat.webp'
import silent from '../../assets/a-silent-voice-stat.webp'
import firefly from '../../assets/firefly-wedding-stat.webp'

const ART = { monster, frieren, steins, april, evangelion, cyberpunk, geass, mob, hunter, silent, firefly }
const ACCENTS = ['#f6cd79', '#b9d6de', '#c2b4ec']

export function Podium({ top, onOpen }) {
  if (!top.length) return <p className="py-8 text-center text-[0.78rem] text-muted">Топ ждёт первую оценку.</p>
  return (
    <div className="space-y-3">
      {top.map((anime, rank) => {
        const artwork = ART[topArtKey(anime)]
        const accent = ACCENTS[rank]
        return (
          <button
            key={anime.id}
            type="button"
            onClick={() => onOpen?.(anime)}
            aria-label={`${rank + 1} место: ${anime.title}, средний балл ${displayScore(anime.avgScore)}. Открыть детали`}
            className="group block w-full overflow-hidden rounded-2xl border border-white/10 bg-[#10141d] text-left shadow-lg transition duration-300 hover:border-white/30 focus-visible:outline-offset-4"
          >
            {artwork ? (
              // Без кадрирования и затемняющих слоёв: целиком показываем оригинальную композицию.
              <img src={artwork} alt="" aria-hidden="true" loading="lazy" decoding="async" className="block h-auto w-full" />
            ) : (
              <div className="relative flex h-36 items-center justify-center overflow-hidden bg-[#111521] sm:h-44">
                <Poster src={anime.poster || anime.seasons?.[0]?.poster} title={anime.title} className="h-full w-24 sm:w-28" imgClassName="object-contain" />
              </div>
            )}
            <div className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <span className="flex shrink-0 items-center gap-1.5 text-[0.65rem] font-bold uppercase tracking-[0.14em]" style={{ color: accent }}><Sparkles size={13} /> {String(rank + 1).padStart(2, '0')}</span>
              <h3 className="min-w-0 flex-1 truncate font-display text-sm font-bold text-white sm:text-base">{anime.title}</h3>
              <span className="shrink-0 font-display text-lg font-extrabold tabular-nums sm:text-xl" style={{ color: accent }}>{displayScore(anime.avgScore)}</span>
              <ArrowUpRight size={16} className="shrink-0 text-white/60 transition group-hover:text-white" aria-hidden="true" />
            </div>
          </button>
        )
      })}
    </div>
  )
}
