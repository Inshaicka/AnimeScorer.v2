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
  if (!top.length) return <p className="py-8 text-center text-[0.78rem] text-muted">Здесь появятся тайтлы с готовым артом и средним баллом выше 9.</p>
  return (
    <div className="space-y-3">
      {top.map((anime, rank) => {
        const artwork = ART[topArtKey(anime)]
        const accent = ACCENTS[rank] || '#a78bfa'
        return (
          <button
            key={anime.id}
            type="button"
            onClick={() => onOpen?.(anime)}
            aria-label={`${rank + 1} место: ${anime.title}, средний балл ${displayScore(anime.avgScore)}. Открыть детали`}
            className="group relative block h-[168px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#10141d] text-left shadow-lg transition duration-300 hover:border-white/30 focus-visible:outline-offset-4 sm:h-[210px] lg:h-[238px]"
          >
            {artwork ? (
              <img src={artwork} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover object-[70%_center] transition-transform duration-700 motion-reduce:transition-none group-hover:scale-[1.02]" />
            ) : (
              <div className="absolute inset-y-0 right-0 w-3/5 opacity-70">
                <Poster src={anime.poster || anime.seasons?.[0]?.poster} title={anime.title} className="h-full w-full" imgClassName="object-center" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#080b12] via-[#080b12]/85 to-[#080b12]/10 sm:via-[#080b12]/55" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080b12]/55 to-transparent" />
            <div className="relative z-10 flex h-full flex-col justify-between p-4 sm:p-6">
              <div className="flex items-center gap-2 text-[0.64rem] font-bold uppercase tracking-[0.2em]" style={{ color: accent }}>
                <Sparkles size={13} /> <span>Место {String(rank + 1).padStart(2, '0')}</span>
              </div>
              <div className="max-w-[68%] sm:max-w-[55%]">
                <h3 className="line-clamp-2 font-display text-lg font-extrabold leading-tight text-white sm:text-2xl lg:text-3xl">{anime.title}</h3>
                <div className="mt-2 flex items-end gap-2 sm:mt-3">
                  <span className="font-display text-2xl font-extrabold leading-none tabular-nums sm:text-3xl" style={{ color: accent }}>{displayScore(anime.avgScore)}</span>
                  <span className="pb-0.5 text-[0.65rem] text-white/70 sm:text-xs">средний балл</span>
                </div>
              </div>
            </div>
            <span className="absolute bottom-4 right-4 grid h-8 w-8 place-items-center rounded-full border border-white/25 bg-black/25 text-white/80 transition group-hover:bg-white group-hover:text-black sm:bottom-6 sm:right-6" aria-hidden="true"><ArrowUpRight size={16} /></span>
          </button>
        )
      })}
    </div>
  )
}
