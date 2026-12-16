import { useState } from 'react'
import { ChartNoAxesColumn, Clapperboard, Clock3, History, RotateCw, Star, TrendingUp, Trophy, Gauge } from 'lucide-react'
import { PageHead } from '../components/ui/PageHead.jsx'
import { EmptyState } from '../components/ui/EmptyState.jsx'
import { Histogram, GenreBars } from '../components/charts/Histogram.jsx'
import { Podium } from '../components/charts/Podium.jsx'
import { SegmentedControl } from '../components/ui/Controls.jsx'
import { buildStats, distribution, genreCounts, topThree, illustratedLeaders } from '../domain/stats.js'
import { displayScore } from '../domain/scoring.js'
import { formatMinutes } from '../domain/time.js'
import { pluralize } from '../lib/utils.js'
export function StatsPage({ animes, onOpen }) {
  const [mode, setMode] = useState('finalScore')
  const stats = buildStats(animes)
  const buckets = distribution(animes, mode)
  const genres = genreCounts(animes)
  const top = illustratedLeaders(animes)
  const withVibe = topThree(animes)[0]

  return (
    <div className="anim-page">
      <PageHead
        eyebrow="Аналитика"
        icon={ChartNoAxesColumn}
        title="Статистика"
        description="Сколько вы смотрите, как оцениваете и что чаще всего попадает в коллекцию."
      />

      {!animes.length ? (
        <EmptyState icon={ChartNoAxesColumn} title="Данных пока нет" description="Оцените первый тайтл — статистика соберётся сама." />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <StatCard icon={Clapperboard} label="Всего аниме" value={stats.total} sub={`${stats.episodes} ${pluralize(stats.episodes, 'серия', 'серии', 'серий')} в сумме`} accent="var(--brand)" />
            <StatCard icon={TrendingUp} label="Эквивалент серий" value={stats.episodesEquivalent} sub="по 20 минут" accent="var(--sky)" />
            <StatCard icon={Clock3} label="Реальное время" value={formatMinutes(stats.allMinutes)} sub={`без пересмотров ${formatMinutes(stats.baseMinutes)}`} accent="var(--mint)" />
            <StatCard icon={RotateCw} label="Пересмотры" value={stats.rewatches} sub={`у ${animes.filter((a) => a.rewatchCount || a.seasons?.some((s) => s.rewatchCount)).length} тайтлов`} accent="var(--amber)" />
            <StatCard icon={Star} label="Средний балл" value={displayScore(stats.avgAverage)} sub="по четырём критериям" accent="var(--mint)" />
            <StatCard icon={Gauge} label="Средний итог" value={displayScore(stats.avgFinal)} sub="с вайбом" accent="var(--brand)" />
            <StatCard icon={History} label="Сезонов" value={animes.reduce((acc, a) => acc + Math.max(1, a.seasons?.length || 0), 0)} sub={`в ${animes.length} тайтлах`} accent="var(--sky)" />
            <StatCard icon={Trophy} label="Высший балл" value={withVibe ? displayScore(withVibe.avgScore) : '—'} sub={withVibe ? withVibe.title : '—'} accent="#f5c85c" />
          </div>

          <section className="card p-4 sm:p-5">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-extrabold">Топ-{top.length}</h2>
                <p className="mt-1 text-xs text-faint">Средний балл выше 9 · тайтлы с готовыми артами · нажмите для деталей</p>
              </div>
              <span className="hidden font-display text-xs font-bold tracking-[0.2em] text-faint sm:block">{top.length ? `01 — ${String(top.length).padStart(2, '0')}` : '—'}</span>
            </div>
            <Podium top={top} onOpen={onOpen} />
          </section>

          <section className="card p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[0.95rem] font-bold">Распределение оценок</h2>
                  <p className="text-[0.68rem] text-faint">Сколько тайтлов на каждом балле от 1 до 10</p>
                </div>
                <SegmentedControl
                  size="sm"
                  value={mode}
                  onChange={setMode}
                  options={[{ value: 'finalScore', label: 'С вайбом' }, { value: 'avgScore', label: 'Без вайба' }]}
                />
              </div>
              <Histogram buckets={buckets} color={mode === 'finalScore' ? 'var(--brand)' : 'var(--mint)'} />
              <p className="mt-2 text-[0.66rem] text-faint">
                {mode === 'finalScore'
                  ? 'Итоговые оценки: средний балл × вайб-коэффициент 1.0–1.5 (личный бонус, не выше 10).'
                  : 'Чистые средние баллы по четырём критериям, без влияния вайба.'}
              </p>
          </section>

          <section className="card p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-display text-[0.95rem] font-bold">Топ-10 жанров</h2>
                <p className="text-[0.68rem] text-faint">По количеству тайтлов в коллекции</p>
              </div>
              <span className="text-[0.68rem] tabular-nums text-faint">{genres.length} из {new Set(animes.flatMap((a) => String(a.genres || '').split(',').map((g) => g.trim()).filter(Boolean))).size} жанров</span>
            </div>
            <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
              <GenreBars genres={genres.slice(0, 5)} />
              <GenreBars genres={genres.slice(5, 10)} />
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function StatCard({ icon: Icon, label, value, sub, accent }) {
  return (
    <div className="card group relative overflow-hidden p-3.5">
      <div className="absolute -right-4 -top-4 h-16 w-16 rounded-full opacity-[0.07] transition group-hover:opacity-15" style={{ background: accent }} />
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${accent} 14%, transparent)`, color: accent }}>
          <Icon size={14} />
        </span>
        <span className="text-[0.68rem] font-medium text-muted">{label}</span>
      </div>
      <div className="mt-2 truncate font-display text-[1.45rem] font-extrabold leading-none tabular-nums" title={String(value)}>{value}</div>
      <div className="mt-1 line-clamp-1 text-[0.64rem] text-faint" title={String(sub)}>{sub}</div>
    </div>
  )
}
