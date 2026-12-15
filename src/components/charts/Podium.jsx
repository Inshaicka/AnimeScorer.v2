import { Crown, Medal, Trophy } from 'lucide-react'
import { Poster } from '../ui/Poster.jsx'
import { displayScore } from '../../domain/scoring.js'

const ORDER = [1, 0, 2]
const MEDALS = [
  { Icon: Crown, color: '#f5c85c', height: 'h-24' },
  { Icon: Trophy, color: '#cbd5e1', height: 'h-[4.5rem]' },
  { Icon: Medal, color: '#d99a6c', height: 'h-14' },
]

export function Podium({ top, onOpen }) {
  if (!top.length) return <p className="py-8 text-center text-[0.78rem] text-muted">Подиум ждёт первую оценку.</p>
  return (
    <div className="grid grid-cols-3 items-end gap-1.5 sm:gap-2.5">
      {ORDER.map((rank) => {
        const anime = top[rank]
        if (!anime) return <div key={rank} />
        const { Icon, color, height } = MEDALS[rank]
        return (
          <button key={anime.id} onClick={() => onOpen?.(anime)} className="group flex min-w-0 flex-col items-center text-center">
            <span className="grid h-6 w-6 place-items-center rounded-full" style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}>
              <Icon size={rank === 0 ? 17 : 14} />
            </span>
            <Poster src={anime.poster || anime.seasons?.[0]?.poster} title={anime.title} className="mt-1.5 aspect-[2/3] w-full max-w-[104px] rounded-xl border border-line transition-transform duration-300 group-hover:-translate-y-1" />
            <div className="mt-1.5 line-clamp-2 w-full text-[0.7rem] font-semibold leading-tight group-hover:text-brand">{anime.title}</div>
            <div className="font-display text-lg font-extrabold tabular-nums" style={{ color }}>{displayScore(anime.avgScore)}</div>
            <div className={`mt-1 flex w-full items-start justify-center rounded-t-lg pt-1.5 text-[0.62rem] font-bold text-black/70 ${height}`}
              style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${color} 55%, transparent), color-mix(in srgb, ${color} 8%, transparent))` }}>
              #{rank + 1}
            </div>
          </button>
        )
      })}
    </div>
  )
}
