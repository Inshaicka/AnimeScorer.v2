import { useEffect, useMemo, useState } from 'react'
import { CircleCheck, Eye, EyeOff, Layers3, LoaderCircle, PlugZap, Search, TriangleAlert, UnfoldVertical, Info } from 'lucide-react'
import { Modal } from '../ui/Modal.jsx'
import { Poster } from '../ui/Poster.jsx'
import { useToast } from '../ui/Toast.jsx'
import { collectFranchise, relationLabel, searchShikimori, ShikimoriError } from '../../services/shikimori.js'
import { buildSyncSeasons, defaultSelectedIds, keepOrphanSeasons, syncSummary } from '../../domain/seasonSync.js'
import { kindLabel } from '../../domain/kinds.js'
import { MAX_SEASONS } from '../../config.js'
import { cn } from '../../lib/utils.js'
import { pluralize } from '../../lib/utils.js'

export function SeasonSyncDialog({ open, onClose, initialQuery = '', seasons, onApply, onOpenConnection }) {
  const toast = useToast()
  const [query, setQuery] = useState(initialQuery)
  const [status, setStatus] = useState('search')
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [progress, setProgress] = useState(null)
  const [selected, setSelected] = useState(() => new Set())
  const [showUnselected, setShowUnselected] = useState(true)

  useEffect(() => {
    if (!open) return
    setQuery(initialQuery)
    setStatus('search')
    setError(null)
    setResult(null)
    setProgress(null)
    setSelected(new Set())
  }, [open, initialQuery])

  const runSearch = async (term = query) => {
    const value = term.trim()
    if (!value) return
    setStatus('searching')
    setError(null)
    try {
      // Поиск и связанные сезоны в одном месте: сначала находим тайтл,
      // затем тянем его related-список (sequel, side_story…).
      const hits = await searchShikimori(value)
      if (!hits.length) {
        setStatus('search')
        toast.warning('Ничего не найдено. Попробуйте другое название.')
        return
      }
      setStatus('loading-related')
      setProgress({ fetches: 0, queued: 1 })
      // Стартуем не только с первого совпадения: выдача уже может содержать
      // второй сезон, которого нет в связях первого.
      const extraSeeds = hits
        .slice(1)
        .filter((hit) => hit.kind === 'tv' && hits[0].title && hit.title.startsWith(hits[0].title))
        .slice(0, 3)
        .map((hit) => hit.id)
      const { entries, truncated, fetches } = await collectFranchise(hits[0].id, {
        onProgress: setProgress,
        seedIds: extraSeeds,
      })
      setResult({ entries, truncated, fetches, base: hits[0] })
      setSelected(defaultSelectedIds(entries))
      setStatus('ready')
    } catch (cause) {
      if (cause?.name === 'AbortError') return
      setError(cause instanceof ShikimoriError
        ? { message: cause.message, hint: cause.detail }
        : { message: 'Не удалось загрузить сезоны.', hint: String(cause?.message || cause) })
      setStatus('error')
    }
  }

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const chosen = useMemo(() => {
    if (!result) return []
    return result.entries.filter((item) => selected.has(item.id))
  }, [result, selected])

  const preview = useMemo(() => {
    if (!result) return { seasons: [], summary: null }
    // Сезоны, которых нет в новой выдаче, не выбрасываем: их данные
    // (пересмотры, серии) дороже, чем «идеальный» список.
    const nextSeasons = keepOrphanSeasons(buildSyncSeasons(chosen, seasons), seasons)
    return { seasons: nextSeasons, summary: syncSummary(nextSeasons, seasons) }
  }, [chosen, seasons, result])

  const apply = () => {
    if (!chosen.length) {
      toast.warning('Выберите хотя бы один сезон.')
      return
    }
    onApply(preview.seasons)
    const { filledEpisodes, filledDuration, filledPoster } = preview.summary
    toast.success(
      `Сезонов: ${chosen.length}. Заполнено: серии — ${filledEpisodes}, минуты — ${filledDuration}, постеры — ${filledPoster}.`,
      { title: 'Сезоны подставлены' },
    )
    onClose()
  }

  const visible = result
    ? result.entries.filter((item) => (showUnselected ? true : selected.has(item.id)))
    : []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Все сезоны Shikimori"
      subtitle="Найдёт тайтл, соберёт продолжения и связанные сезоны, а затем создаст их все сразу — по порядку выхода."
      icon={Layers3}
      size="lg"
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[0.7rem] text-faint">
            {status === 'ready'
              ? `${chosen.length} ${pluralize(chosen.length, 'сезон выбран', 'сезона выбрано', 'сезонов выбрано')} · максимум ${MAX_SEASONS}`
              : 'Поиск идёт по тем же кешам, что и обычный поиск — 24 часа.'}
          </span>
          <div className="flex gap-2">
            <button className="btn btn-soft flex-1 sm:flex-none" onClick={onClose}>Отмена</button>
            <button className="btn btn-primary flex-1 sm:flex-none" onClick={apply} disabled={status !== 'ready' || !chosen.length}>
              <UnfoldVertical size={15} /> Подставить {chosen.length || ''}
            </button>
          </div>
        </div>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); runSearch() }} className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input
            className="input !pl-9"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Название тайтла, например: Ну не может моя сестрёнка…"
            maxLength={200}
            data-autofocus
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={!query.trim() || status === 'searching' || status === 'loading-related'}>
          {status === 'searching' || status === 'loading-related'
            ? <LoaderCircle size={16} className="animate-spin" />
            : <Search size={16} />}
          Найти
        </button>
      </form>

      {status === 'loading-related' ? (
        <p className="mt-3 flex items-center gap-2 text-[0.76rem] text-muted">
          <LoaderCircle size={13} className="animate-spin" />
          Собираем связанные сезоны… {progress ? `запрос ${progress.fetches + 1}` : ''}
        </p>
      ) : null}

      {status === 'error' ? (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-rose/30 bg-rose/10 p-3.5 text-sm">
          <TriangleAlert size={18} className="mt-0.5 shrink-0 text-rose" />
          <div className="min-w-0">
            <p className="font-semibold">{error?.message}</p>
            {error?.hint ? <p className="mt-0.5 break-words text-[0.76rem] text-muted">{error.hint}</p> : null}
            <button
              type="button"
              className="btn btn-soft mt-2 !px-2.5 !py-1 text-[0.72rem]"
              onClick={() => { onClose(); onOpenConnection?.() }}
            >
              <PlugZap size={13} /> Проверить подключение
            </button>
          </div>
        </div>
      ) : null}

      {status === 'ready' && result ? (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Poster src={result.base.thumb || result.base.poster} title={result.base.title} className="h-11 w-8 shrink-0 rounded-md" />
              <div className="min-w-0">
                <div className="truncate text-[0.82rem] font-semibold">{result.base.title}</div>
                <div className="text-[0.66rem] text-faint">
                  Найдено {result.entries.length} {pluralize(result.entries.length, 'запись', 'записи', 'записей')}
                  {' · '}запросов к Shikimori: {result.fetches}
                  {result.truncated ? ' · найден не весь список: связей больше, чем позволил лимит обхода' : ''}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowUnselected((v) => !v)}
              className="btn btn-ghost !px-2 !py-1 text-[0.7rem]"
            >
              {showUnselected ? <EyeOff size={13} /> : <Eye size={13} />}
              {showUnselected ? 'Только выбранные' : 'Показать все'}
            </button>
          </div>

          <div className="space-y-1.5">
            {visible.map((item) => {
              const isSelected = selected.has(item.id)
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggle(item.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition-colors',
                    isSelected
                      ? 'border-brand/40 bg-brand/[0.08]'
                      : 'border-line bg-black/[0.08] hover:border-line-strong light:bg-white/50',
                  )}
                  aria-pressed={isSelected}
                >
                  <span className={cn(
                    'grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-colors',
                    isSelected ? 'border-brand bg-brand text-white' : 'border-line-strong text-transparent',
                  )}>
                    <CircleCheck size={13} />
                  </span>
                  <Poster src={item.thumb || item.poster} title={item.title} className="h-11 w-8 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.78rem] font-medium">{item.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.62rem] text-faint">
                      <span className="rounded bg-white/[0.06] px-1 py-0.5 text-muted">
                        {item.isRoot ? 'Искомый тайтл' : relationLabel(item.relationKind)}
                      </span>
                      <span>{kindLabel(item.kind)}</span>
                      {item.episodes ? <span>{item.episodes} эп.</span> : null}
                      {item.duration ? <span>{item.duration} мин</span> : null}
                      {item.date ? <span>{item.date.slice(0, 4)}</span> : null}
                    </div>
                  </div>
                  {isSelected ? <CircleCheck size={14} className="shrink-0 text-brand" /> : null}
                </button>
              )
            })}
          </div>

          {preview.summary ? (
            <div className="rounded-xl border border-line bg-black/[0.1] p-2.5 text-[0.7rem] light:bg-white/50">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-muted">
                <Info size={12} className="text-sky" /> Что изменится
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-faint">
                <span>Будет сезонов: <b className="text-ink">{preview.seasons.length}</b></span>
                <span>Заполнятся серии: <b className="text-ink">{preview.summary.filledEpisodes}</b></span>
                <span>будут минуты: <b className="text-ink">{preview.summary.filledDuration}</b></span>
                <span>постеры: <b className="text-ink">{preview.summary.filledPoster}</b></span>
                {preview.summary.keptValues ? <span className="text-amber">ваши значения сохранены: {preview.summary.keptValues}</span> : null}
              </div>
              <p className="mt-1 text-[0.64rem] leading-snug text-faint">
                Уже заполненные серии, минуты и постеры не перезаписываются — пересмотры тоже сохраняются.
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  )
}
