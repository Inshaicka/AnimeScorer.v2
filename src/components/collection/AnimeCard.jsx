import { Eye, Pencil, Timer, RotateCw, Clapperboard, Trash2 } from 'lucide-react'
import { Poster } from '../ui/Poster.jsx'
import { Radar } from '../ui/Radar.jsx'
import { BookmarkButtons, BookmarkPill, BOOKMARK_META } from './BookmarkButtons.jsx'
import { displayScore, scoreTone } from '../../domain/scoring.js'
import { formatMinutes, totalEpisodes, totalRewatches, watchTime } from '../../domain/time.js'
import { cn } from '../../lib/utils.js'

function genreList(genres) {
  return String(genres || '')
    .split(',')
    .map((genre) => genre.trim())
    .filter(Boolean)
}

function Title({ anime, className }) {
  return (
    <h3 className={cn('line-clamp-2 font-display font-bold leading-snug', className)} title={anime.title}>
      {anime.title}
    </h3>
  )
}

function Stat({ icon: Icon, children, title }) {
  return (
    <span className="inline-flex items-center gap-1 text-[0.66rem] text-muted" title={title}>
      <Icon size={11} className="text-faint" />
      {children}
    </span>
  )
}

export function AnimeCard({ anime, mode = 'default', onOpen, onEdit, onDelete, onBookmark }) {
  const poster = anime.poster || anime.seasons?.[0]?.poster || ''
  const tone = scoreTone(anime.avgScore)
  const seasons = anime.seasons?.length || 1
  const episodes = totalEpisodes(anime)
  const rewatches = totalRewatches(anime)
  const time = watchTime(anime)
  const genres = genreList(anime.genres)

  if (mode === 'compact') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(anime)}
        onKeyDown={(event) => { if (event.key === 'Enter') onOpen(anime) }}
        className="group flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-black/[0.1] px-2.5 py-2 transition-all duration-200 hover:border-line-strong hover:bg-white/[0.04] light:bg-white/60"
      >
        <Poster src={poster} title={anime.title} className="h-12 w-9 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Title anime={anime} className="!line-clamp-1 text-[0.8rem]" />
            <BookmarkPill value={anime.bookmark} />
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <Stat icon={Clapperboard}>{episodes} эп.</Stat>
            <Stat icon={Timer}>{time.allMinutes ? formatMinutes(time.allMinutes) : '—'}</Stat>
            {rewatches ? <Stat icon={RotateCw}>×{rewatches}</Stat> : null}
          </div>
        </div>
        <div className="hidden shrink-0 sm:block"><BookmarkButtons value={anime.bookmark} onChange={(value) => onBookmark(anime, value)} size="sm" /></div>
        <div className="flex shrink-0 items-baseline gap-1.5 pl-1">
          <span className={cn('font-display text-base font-extrabold tabular-nums', `score-${tone}`)}>{displayScore(anime.avgScore)}</span>
          <span className="text-[0.62rem] text-faint">/ {displayScore(anime.finalScore)}</span>
        </div>
        <div className="flex shrink-0 gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          <button className="grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-white/8 hover:text-ink" onClick={(e) => { e.stopPropagation(); onEdit(anime) }} aria-label={`Редактировать ${anime.title}`}><Pencil size={13} /></button>
          <button className="grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-white/8 hover:text-rose" onClick={(e) => { e.stopPropagation(); onDelete(anime) }} aria-label={`Удалить ${anime.title}`}><Trash2 size={13} /></button>
        </div>
      </div>
    )
  }

  if (mode === 'gallery') {
    return (
      <article
        role="button"
        tabIndex={0}
        onClick={() => onOpen(anime)}
        onKeyDown={(event) => { if (event.key === 'Enter') onOpen(anime) }}
        className="group relative cursor-pointer overflow-hidden rounded-2xl border border-line bg-surface-strong transition-all duration-300 hover:-translate-y-1 hover:border-brand/40 hover:shadow-[0_20px_40px_-20px_rgba(0,0,0,0.7)]"
      >
        <Poster src={poster} title={anime.title} className="aspect-[2/3] w-full" imgClassName="transition-transform duration-500 group-hover:scale-[1.04]" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/10" />
        <div className="absolute left-2 top-2 flex items-center gap-1">
          <span className={cn('rounded-md bg-black/55 px-1.5 py-0.5 font-display text-[0.7rem] font-extrabold tabular-nums backdrop-blur', `score-${tone}`)}>
            {displayScore(anime.avgScore)}
          </span>
          <BookmarkPill value={anime.bookmark} />
        </div>
        <div className="absolute right-2 top-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[0.6rem] font-semibold text-white/80 backdrop-blur">{seasons} с.</div>
        <div className="absolute inset-x-0 bottom-0 p-2.5">
          <h3 className="line-clamp-2 font-display text-[0.8rem] font-bold leading-tight text-white drop-shadow">{anime.title}</h3>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-[0.62rem] text-white/60">{episodes} эп. · {time.allMinutes ? formatMinutes(time.allMinutes) : '—'}</span>
            <span className="text-[0.62rem] font-bold text-white/85">итог {displayScore(anime.finalScore)}</span>
          </div>
          <div className="mt-1.5 hidden gap-1 group-hover:flex">
            <BookmarkButtons value={anime.bookmark} onChange={(value) => onBookmark(anime, value)} size="sm" />
            <span className="ml-auto flex gap-1">
              <button className="grid h-6 w-6 place-items-center rounded-md bg-black/50 text-white/80 backdrop-blur hover:text-white" onClick={(e) => { e.stopPropagation(); onEdit(anime) }} aria-label={`Редактировать ${anime.title}`}><Pencil size={12} /></button>
              <button className="grid h-6 w-6 place-items-center rounded-md bg-black/50 text-white/80 backdrop-blur hover:text-rose" onClick={(e) => { e.stopPropagation(); onDelete(anime) }} aria-label={`Удалить ${anime.title}`}><Trash2 size={12} /></button>
            </span>
          </div>
        </div>
      </article>
    )
  }

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onOpen(anime)}
      onKeyDown={(event) => { if (event.key === 'Enter') onOpen(anime) }}
      className="group cursor-pointer rounded-2xl border border-line bg-black/[0.12] p-2.5 transition-all duration-200 hover:border-line-strong hover:bg-white/[0.04] light:bg-white/60 light:hover:bg-white/90"
    >
      <div className="flex gap-3">
        <div className="relative shrink-0">
          <Poster src={poster} title={anime.title} className="h-[108px] w-[76px] rounded-xl" />
          <span className="absolute -bottom-1 -right-1 rounded-lg border border-line bg-surface-strong/95 px-1.5 py-0.5 text-[0.58rem] font-semibold text-muted backdrop-blur">
            {seasons} сез.
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start justify-between gap-1.5">
            <Title anime={anime} className="text-[0.86rem]" />
            <div className="flex shrink-0 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
              <button className="grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-white/8 hover:text-ink" onClick={(e) => { e.stopPropagation(); onEdit(anime) }} aria-label={`Редактировать ${anime.title}`}><Pencil size={13} /></button>
              <button className="grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-white/8 hover:text-rose" onClick={(e) => { e.stopPropagation(); onDelete(anime) }} aria-label={`Удалить ${anime.title}`}><Trash2 size={13} /></button>
            </div>
          </div>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
            {anime.bookmark ? <BookmarkPill value={anime.bookmark} /> : null}
            {genres.slice(0, 2).map((genre) => (
              <span key={genre} className="truncate rounded bg-white/[0.06] px-1.5 py-0.5 text-[0.6rem] text-muted light:bg-black/5">{genre}</span>
            ))}
            {genres.length > 2 ? <span className="text-[0.6rem] text-faint">+{genres.length - 2}</span> : null}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Stat icon={Clapperboard} title="Эпизоды">{episodes} эп.</Stat>
            <Stat icon={Timer} title="Время с пересмотрами">{time.allMinutes ? formatMinutes(time.allMinutes) : '—'}</Stat>
            {rewatches ? <Stat icon={RotateCw} title="Пересмотры">×{rewatches}</Stat> : null}
          </div>
          <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
            <div className="text-muted"><Radar anime={anime} size={54} /></div>
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex"><BookmarkButtons value={anime.bookmark} onChange={(value) => onBookmark(anime, value)} size="sm" /></div>
              <div className="text-right">
                <div className={cn('font-display text-lg font-extrabold leading-none tabular-nums', `score-${tone}`)}>{displayScore(anime.avgScore)}</div>
                <div className="mt-0.5 text-[0.58rem] text-faint">итог {displayScore(anime.finalScore)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}
