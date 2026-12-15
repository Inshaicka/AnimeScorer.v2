import { useMemo, useState } from 'react'
import { Layers, ArrowRight } from 'lucide-react'
import { PageHead } from '../components/ui/PageHead.jsx'
import { Poster } from '../components/ui/Poster.jsx'
import { EmptyState } from '../components/ui/EmptyState.jsx'
import { BENCHMARK_CRITERIA, BENCHMARK_GENRES } from '../data/benchmarks.js'
import { benchmarkField, groupBenchmarks, matchGenres } from '../domain/benchmarks.js'
import { displayScore } from '../domain/scoring.js'
import { cn } from '../lib/utils.js'
import { matchTags } from '../domain/adminTags.js'

const BUCKET_COLORS = ['#10b981', '#34d399', '#22c55e', '#3b82f6', '#60a5fa', '#8b5cf6', '#f59e0b', '#f97316', '#ef4444', '#dc2626']

export function BenchmarksPage({ animes, onOpen }) {
  const [genre, setGenre] = useState('all')
  const [criterion, setCriterion] = useState('avg')
  const [selectedTags, setSelectedTags] = useState([])
  const [tagMode, setTagMode] = useState('all')
  const tagOptions = useMemo(() => {
    const options = new Map()
    for (const anime of animes) for (const source of ['shikimoriTags', 'anilistTags']) {
      for (const tag of Array.isArray(anime[source]) ? anime[source] : []) {
        if (typeof tag !== 'string' || !tag.trim()) continue
        const key = JSON.stringify([source, tag])
        options.set(key, { key, source, tag })
      }
    }
    return [...options.values()].sort((a, b) => a.source.localeCompare(b.source) || a.tag.localeCompare(b.tag, 'ru'))
  }, [animes])

  const filtered = useMemo(
    () => animes.filter((anime) => (genre === 'all' || matchGenres(anime).includes(genre)) && matchTags(anime, selectedTags, tagMode)),
    [animes, genre, selectedTags, tagMode],
  )

  const buckets = useMemo(() => groupBenchmarks(filtered, criterion), [filtered, criterion])

  const activeGenre = BENCHMARK_GENRES.find((item) => item.key === genre)
  const total = filtered.length

  return (
    <div className="anim-page">
      <PageHead
        eyebrow="Ориентиры"
        icon={Layers}
        title="Эталоны по жанрам"
        description="Ваши уже оценённые тайтлы, разложенные по баллам внутри жанра. Опора, чтобы новая оценка стояла на своём месте, а не «по памяти»."
      />

      <div className="mb-4 space-y-2.5">
        <div className="scroll-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          <button onClick={() => setGenre('all')} className={cn('chip shrink-0', genre === 'all' && 'chip-active')}>
            Все <span className="tabular-nums opacity-60">{animes.length}</span>
          </button>
          {BENCHMARK_GENRES.map((item) => {
            const count = animes.filter((anime) => matchGenres(anime).includes(item.key)).length
            return (
              <button key={item.key} onClick={() => setGenre(item.key)} className={cn('chip shrink-0', genre === item.key && 'chip-active')}>
                {item.label} <span className="tabular-nums opacity-60">{count}</span>
              </button>
            )
          })}
        </div>
        <div className="rounded-2xl border border-line bg-black/10 p-3 light:bg-white/50">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted">Фильтр по тегам</span>
            <select aria-label="Добавить тег" className="max-w-full rounded-lg border border-line bg-surface-strong px-2 py-1.5 text-xs text-ink" value="" disabled={!tagOptions.length} onChange={(event) => {
              const [source, tag] = JSON.parse(event.target.value || '[]')
              if (source && !selectedTags.some((item) => item.source === source && item.tag === tag)) setSelectedTags((prev) => [...prev, { source, tag }])
            }}>
              <option value="">{tagOptions.length ? 'Добавить тег…' : 'Сначала загрузите теги в админ-панели'}</option>
              <optgroup label="Shikimori">{tagOptions.filter((item) => item.source === 'shikimoriTags').map((item) => <option key={item.key} value={item.key}>{item.tag}</option>)}</optgroup>
              <optgroup label="AniList">{tagOptions.filter((item) => item.source === 'anilistTags').map((item) => <option key={item.key} value={item.key}>{item.tag}</option>)}</optgroup>
            </select>
            <button aria-pressed={tagMode === 'all'} className={cn('chip', tagMode === 'all' && 'chip-active')} onClick={() => setTagMode('all')}>Все теги</button>
            <button aria-pressed={tagMode === 'any'} className={cn('chip', tagMode === 'any' && 'chip-active')} onClick={() => setTagMode('any')}>Любой тег</button>
            {selectedTags.length ? <button className="text-xs text-brand" onClick={() => setSelectedTags([])}>Сбросить</button> : null}
          </div>
          {selectedTags.length ? <div className="mt-2 flex flex-wrap gap-1.5">{selectedTags.map((item) => <button key={JSON.stringify(item)} className="chip chip-active" onClick={() => setSelectedTags((prev) => prev.filter((tag) => tag.source !== item.source || tag.tag !== item.tag))} aria-label={`Убрать тег ${item.tag}`}>{item.source === 'shikimoriTags' ? 'Shikimori' : 'AniList'} · {item.tag} ×</button>)}</div> : null}
          <p className="mt-2 text-[0.68rem] text-faint">Выбранные теги сочетаются с жанром и критерием. AniList использует английские названия.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[0.68rem] text-faint">Критерий:</span>
          {BENCHMARK_CRITERIA.map((item) => (
            <button key={item.key} onClick={() => setCriterion(item.key)} className={cn('chip', criterion === item.key && 'chip-active')}>
              {item.label}
            </button>
          ))}
          <span className="ml-auto text-[0.68rem] tabular-nums text-faint">
            {activeGenre ? `${activeGenre.label} · ` : ''}{total} тайтлов
          </span>
        </div>
      </div>

      {!animes.length ? (
        <EmptyState icon={Layers} title="Эталоны появятся с первыми оценками" description="Оцените несколько тайтлов — здесь автоматически соберутся ориентиры по каждому жанру и критерию." />
      ) : !total ? (
        <EmptyState icon={Layers} title="Ничего не найдено" description="Измените жанр или выбранные теги." />
      ) : (
        <div className="space-y-2.5">
          {buckets.map((bucket, index) => {
            if (!bucket.items.length) return null
            const color = BUCKET_COLORS[index]
            return (
              <section key={bucket.score} className="card overflow-hidden">
                <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-2">
                  <span className="grid h-7 w-7 place-items-center rounded-lg font-display text-[0.82rem] font-extrabold tabular-nums" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
                    {bucket.score}
                  </span>
                  <span className="text-[0.72rem] text-muted">
                    {bucket.items.length} {bucket.items.length === 1 ? 'тайтл' : bucket.items.length < 5 ? 'тайтла' : 'тайтлов'}
                  </span>
                  <div className="ml-2 hidden h-1 flex-1 overflow-hidden rounded-full bg-white/5 sm:block">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, bucket.items.length * 14)}%`, background: color, opacity: 0.55 }} />
                  </div>
                </div>
                <div className="scroll-thin flex gap-2 overflow-x-auto p-2.5">
                  {bucket.items.map((anime) => (
                    <button
                      key={anime.id}
                      onClick={() => onOpen?.(anime)}
                      className="group flex w-[146px] shrink-0 items-center gap-2 rounded-xl border border-transparent p-1 text-left transition hover:border-line hover:bg-white/[0.04]"
                    >
                      <Poster src={anime.poster || anime.seasons?.[0]?.poster} title={anime.title} className="h-[62px] w-[44px] shrink-0 rounded-md" />
                      <div className="min-w-0">
                        <div className="line-clamp-2 text-[0.7rem] font-semibold leading-tight group-hover:text-brand">{anime.title}</div>
                        <div className="mt-0.5 flex items-center gap-1 text-[0.64rem] text-faint">
                          {displayScore(benchmarkField(anime, criterion))}
                          <ArrowRight size={9} />
                          <span style={{ color }}>{bucket.score}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
