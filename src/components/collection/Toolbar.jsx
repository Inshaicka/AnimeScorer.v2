import { useState } from 'react'
import { ArrowDownWideNarrow, ArrowUpWideNarrow, Filter, GalleryVerticalEnd, ListFilter, Rows3, Search, SlidersHorizontal, X } from 'lucide-react'
import { cn } from '../../lib/utils.js'
import { SORT_FIELDS, SCORE_RANGES, BOOKMARK_FILTERS, GENRE_TABS, hasActiveFilters, normalizeFilters, parseSort, serializeSort } from '../../domain/listFilters.js'

export const VIEW_MODES = [
  { value: 'default', label: 'Стандарт', icon: Rows3 },
  { value: 'compact', label: 'Компакт', icon: ListFilter },
  { value: 'gallery', label: 'Галерея', icon: GalleryVerticalEnd },
]

export function Toolbar({
  query, onQuery, sort, onSort, view, onView, count, total,
  filters, onFilters, genreCounts,
}) {
  const [open, setOpen] = useState(false)
  const { field, dir } = parseSort(sort)
  const safe = normalizeFilters(filters)
  const active = hasActiveFilters(safe)

  const setFilter = (patch) => onFilters({ ...safe, ...patch })
  const resetFilters = () => onFilters({ genre: 'all', score: 'all', bookmark: null })

  return (
    <div className="card mb-4 p-2.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Название, жанр или описание…"
            className="input !border-transparent !bg-transparent !py-2 !pl-9 !pr-8 focus:!border-brand/40 focus:!bg-bg-soft/60"
            aria-label="Поиск по коллекции"
          />
          {query ? (
            <button onClick={() => onQuery('')} className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-faint hover:bg-white/8 hover:text-ink" aria-label="Очистить поиск">
              <X size={13} />
            </button>
          ) : null}
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto sm:justify-end sm:overflow-visible">
          <button
            onClick={() => setOpen((value) => !value)}
            className={cn('btn btn-soft !px-2 !py-1.5 text-[0.7rem] relative', (open || active) && '!text-brand')}
            aria-expanded={open}
            title="Фильтры по жанру, баллу и закладкам"
          >
            <SlidersHorizontal size={13} />
            Фильтры
            {active ? <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-brand ring-2 ring-bg" /> : null}
          </button>

          <div className="inline-flex items-center rounded-lg border border-line bg-black/15 p-0.5 light:bg-white/50">
            <select
              value={field}
              onChange={(event) => onSort(serializeSort({ field: event.target.value, dir }))}
              className="cursor-pointer rounded-md bg-transparent px-2 py-1 text-[0.7rem] font-medium text-ink outline-none"
              aria-label="Сортировать по"
            >
              {SORT_FIELDS.map((option) => (
                <option key={option.value} value={option.value} className="bg-bg text-ink">
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => onSort(serializeSort({ field, dir: dir === 'desc' ? 'asc' : 'desc' }))}
            className="btn btn-soft !px-2 !py-1.5 text-[0.7rem]"
            title={dir === 'desc' ? 'Сейчас по убыванию — переключить на возрастание' : 'Сейчас по возрастанию — переключить на убывание'}
          >
            {dir === 'desc' ? <ArrowDownWideNarrow size={13} /> : <ArrowUpWideNarrow size={13} />}
            {dir === 'desc' ? 'Убыв.' : 'Возр.'}
          </button>

          <div className="inline-flex rounded-lg border border-line bg-black/15 p-0.5 light:bg-white/50">
            {VIEW_MODES.map((mode) => (
              <button
                key={mode.value}
                onClick={() => onView(mode.value)}
                className={cn('grid h-7 w-7 place-items-center rounded-md text-faint transition-colors hover:text-ink', view === mode.value && 'bg-brand/18 text-brand')}
                title={`Вид: ${mode.label}`}
                aria-label={`Вид: ${mode.label}`}
                aria-pressed={view === mode.value}
              >
                <mode.icon size={14} />
              </button>
            ))}
          </div>
          <span className="ml-1 hidden text-[0.68rem] tabular-nums text-faint sm:inline">{count} / {total}</span>
        </div>
      </div>

      {open ? (
        <div className="anim-pop mt-2.5 space-y-2.5 border-t border-line pt-2.5">
          <ChipRow label="Жанр">
            <Chip group="Жанр" name="Все" active={safe.genre === 'all'} onClick={() => setFilter({ genre: 'all' })}>
              Все <span className="tabular-nums opacity-60">{total}</span>
            </Chip>
            {GENRE_TABS
              .map((genre) => ({ ...genre, n: Number(genreCounts?.get?.(genre.key)) || 0 }))
              .filter((genre) => genre.n > 0)
              .sort((a, b) => b.n - a.n)
              .map((genre) => (
                <Chip group="Жанр" name={genre.label} key={genre.key} active={safe.genre === genre.key} onClick={() => setFilter({ genre: genre.key })}>
                  {genre.label} <span className="tabular-nums opacity-60">{genre.n}</span>
                </Chip>
              ))}
          </ChipRow>

          <ChipRow label="Итог">
            {SCORE_RANGES.map((range) => (
              <Chip group="Итог" name={range.label} key={range.value} active={safe.score === range.value} onClick={() => setFilter({ score: range.value })}>
                {range.label}
              </Chip>
            ))}
          </ChipRow>

          <ChipRow label="Закладки">
            <Chip group="Закладки" name="Любые" active={!safe.bookmark} onClick={() => setFilter({ bookmark: null })}>Любые</Chip>
            {BOOKMARK_FILTERS.map((item) => (
              <Chip group="Закладки" name={item.label} key={item.value} active={safe.bookmark === item.value} onClick={() => setFilter({ bookmark: item.value })}>
                {item.label}
              </Chip>
            ))}
          </ChipRow>

          {active ? (
            <button onClick={resetFilters} className="btn btn-ghost !px-2 !py-1 text-[0.68rem]">
              <Filter size={12} /> Сбросить фильтры
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function ChipRow({ label, children }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 w-16 shrink-0 text-[0.66rem] text-faint">{label}</span>
      {children}
    </div>
  )
}

// Подпись передаём явно: у жанра в чипе ещё счётчик, а у диапазона — тире.
// Так скринридер (и автотест) видит «Итог: 9–10», а не «Итог: –».
function Chip({ active, onClick, children, name, group }) {
  return (
    <button
      onClick={onClick}
      className={cn('chip !py-1 text-[0.68rem]', active && 'chip-active')}
      aria-pressed={active}
      aria-label={group && name ? `${group}: ${name}` : undefined}
    >
      {children}
    </button>
  )
}
