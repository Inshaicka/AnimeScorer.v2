import { Camera, Film, ImagePlus, Minus, Plus, RotateCw, ScanSearch, Timer, Trash2, Eye } from 'lucide-react'
import { Poster } from '../ui/Poster.jsx'
import { cn } from '../../lib/utils.js'
import { formatMinutes } from '../../domain/time.js'

export function SeasonEditor({
  season,
  index,
  onChange,
  onRemove,
  canRemove,
  onSearch,
  onUpload,
  onPreview,
}) {
  const update = (patch) => onChange(index, { ...season, ...patch })
  const numeric = (value, max = 9999) => {
    const n = Math.round(Number(value))
    if (!Number.isFinite(n)) return 0
    return Math.min(max, Math.max(0, n))
  }
  const minutes = numeric(season.episodes) * numeric(season.episodeDuration)

  return (
    <div className="@container anim-pop min-w-0 overflow-hidden rounded-2xl border border-line bg-black/[0.14] p-3 light:bg-white/55">
      <div className="flex items-start gap-3">
        <div className="group relative shrink-0">
          <button
            type="button"
            onClick={() => onPreview?.(season.poster)}
            className="block overflow-hidden rounded-xl border border-line"
            aria-label={season.poster ? 'Увеличить постер сезона' : `Постер сезона ${season.num}`}
          >
            <Poster src={season.poster} title={`Сезон ${season.num}`} className="h-[92px] w-[64px]" />
            {season.poster ? (
              <span className="absolute inset-0 grid place-items-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                <Eye size={16} className="text-white" />
              </span>
            ) : null}
          </button>
        </div>

        <div className="min-w-0 flex-1">
          {/* Шапка: слева название и длительность, справа кнопки. На узкой
              карточке кнопки переносятся на отдельную строку, а не вылезают. */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-brand/15 text-[0.7rem] font-bold text-brand">{season.num}</span>
              <span className="whitespace-nowrap font-display text-[0.84rem] font-bold">Сезон {season.num}</span>
              {minutes ? (
                <span className="whitespace-nowrap rounded bg-white/5 px-1.5 py-0.5 text-[0.64rem] tabular-nums text-muted">
                  {formatMinutes(minutes)}
                </span>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onSearch?.(index)}
                className="btn btn-soft !px-2 !py-1 text-[0.68rem]"
                title="Найти постер и данные сезона на Shikimori"
              >
                <ScanSearch size={13} />
                <span className="sr-only @[420px]:not-sr-only">Shikimori</span>
              </button>
              <button
                type="button"
                onClick={() => onUpload?.(index)}
                className="btn btn-soft btn-icon !h-7 !w-7"
                title="Загрузить постер файлом"
                aria-label={`Загрузить постер сезона ${season.num}`}
              >
                <ImagePlus size={13} />
              </button>
              {season.poster ? (
                <button
                  type="button"
                  onClick={() => update({ poster: '' })}
                  className="btn btn-ghost btn-icon !h-7 !w-7 text-faint hover:text-rose"
                  title="Удалить постер сезона"
                  aria-label={`Удалить постер сезона ${season.num}`}
                >
                  <Trash2 size={13} />
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2 @[300px]:gap-2 max-[299px]:grid-cols-1">
            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-[0.6rem] font-semibold uppercase tracking-wider text-faint">
                <Film size={10} /> Серии
              </span>
              <input
                type="number"
                min="0"
                max="9999"
                value={season.episodes || ''}
                placeholder="0"
                onChange={(event) => update({ episodes: numeric(event.target.value) })}
                className="input !py-1.5 text-center font-display font-bold tabular-nums"
                aria-label={`Серии в сезоне ${season.num}`}
              />
            </label>
            <label className="block">
              <span className="mb-1 flex items-center gap-1 text-[0.6rem] font-semibold uppercase tracking-wider text-faint">
                <Timer size={10} /> Мин/эп
              </span>
              <input
                type="number"
                min="0"
                max="999"
                value={season.episodeDuration || ''}
                placeholder="0"
                onChange={(event) => update({ episodeDuration: numeric(event.target.value, 999) })}
                className="input !py-1.5 text-center font-display font-bold tabular-nums"
                aria-label={`Длительность серии, минут, сезон ${season.num}`}
              />
            </label>
            <div>
              <span className="mb-1 flex items-center gap-1 text-[0.6rem] font-semibold uppercase tracking-wider text-faint">
                <RotateCw size={10} /> Пересм.
              </span>
              <div className="flex h-[34px] items-center justify-between rounded-[0.85rem] border border-line bg-bg-soft/80 px-1">
                <button
                  type="button"
                  onClick={() => update({ rewatchCount: Math.max(0, numeric(season.rewatchCount) - 1) })}
                  className="grid h-6 w-6 place-items-center rounded-md text-muted transition hover:bg-white/8 hover:text-ink disabled:opacity-30"
                  disabled={!numeric(season.rewatchCount)}
                  aria-label="Уменьшить пересмотры"
                >
                  <Minus size={12} />
                </button>
                <span className="font-display text-sm font-bold tabular-nums">{numeric(season.rewatchCount)}</span>
                <button
                  type="button"
                  onClick={() => update({ rewatchCount: numeric(season.rewatchCount) + 1 })}
                  className="grid h-6 w-6 place-items-center rounded-md text-muted transition hover:bg-white/8 hover:text-ink"
                  aria-label="Увеличить пересмотры"
                >
                  <Plus size={12} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
        <span className="text-[0.64rem] text-faint">
          {season.poster ? (season.poster.startsWith('data:') ? 'Загруженный постер' : 'Постер Shikimori') : 'Без постера'}
        </span>
        {canRemove ? (
          <button
            type="button"
            onClick={() => onRemove(index)}
            className="flex items-center gap-1 text-[0.68rem] font-medium text-faint transition hover:text-rose"
          >
            <Trash2 size={11} /> Удалить сезон
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function SeasonGrid({ children, className }) {
  return <div className={cn('grid gap-2.5 sm:grid-cols-2', className)}>{children}</div>
}
