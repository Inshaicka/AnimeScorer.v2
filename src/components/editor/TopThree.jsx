import { Award, ChevronRight, Crown, Medal, Trophy } from 'lucide-react'
import { Poster } from '../ui/Poster.jsx'
import { displayScore } from '../../domain/scoring.js'
import { topByAverage } from '../../domain/anime.js'

const RANKS = [
  { Icon: Crown, color: '#f5c85c', label: '1' },
  { Icon: Trophy, color: '#cbd5e1', label: '2' },
  { Icon: Medal, color: '#d99a6c', label: '3' },
]

export function TopThree({ list, onEdit, onShowAll }) {
  const top = topByAverage(list)
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-amber/15 text-amber"><Award size={15} /></span>
          <div>
            <h2 className="font-display text-[0.9rem] font-bold leading-none">Мой топ-3</h2>
            <p className="mt-0.5 text-[0.66rem] text-faint">По среднему баллу · нажмите, чтобы отредактировать</p>
          </div>
        </div>
        <button onClick={onShowAll} className="flex items-center gap-0.5 text-[0.72rem] font-medium text-muted transition hover:text-ink">
          Все <ChevronRight size={13} />
        </button>
      </div>

      {top.length ? (
        <ol className="divide-y divide-line">
          {top.map((anime, index) => {
            const { Icon, color } = RANKS[index]
            return (
              <li key={anime.id}>
                <button
                  type="button"
                  onClick={() => onEdit(anime)}
                  className="group flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
                >
                  <span className="relative">
                    <Poster src={anime.poster || anime.seasons?.[0]?.poster} title={anime.title} className="h-12 w-9 shrink-0 rounded-lg" />
                    <span className="absolute -left-1 -top-1 grid h-[18px] w-[18px] place-items-center rounded-full text-[9px] font-bold text-black shadow" style={{ background: color }}>
                      {index + 1}
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.82rem] font-semibold group-hover:text-brand">{anime.title}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[0.64rem] text-faint">
                      <Icon size={11} style={{ color }} />
                      {anime.seasons?.length || 1} {(anime.seasons?.length || 1) === 1 ? 'сезон' : 'сез.'} · итог {displayScore(anime.finalScore)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-lg font-extrabold tabular-nums text-mint">{displayScore(anime.avgScore)}</div>
                    <div className="text-[0.6rem] uppercase tracking-wider text-faint">средний</div>
                  </div>
                </button>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="px-4 py-6 text-center text-[0.78rem] text-muted">
          Пока пусто. Первая оценка соберёт топ автоматически.
        </div>
      )}
    </section>
  )
}
