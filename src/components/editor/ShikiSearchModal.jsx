import { useEffect, useRef, useState } from 'react'
import { CircleCheck, LoaderCircle, Search, ScanSearch, TriangleAlert, PlugZap } from 'lucide-react'
import { Modal } from '../ui/Modal.jsx'
import { Poster } from '../ui/Poster.jsx'
import { ShikimoriError, searchShikimori, shikiDisabled } from '../../services/shikimori.js'
import { kindLabel } from '../../domain/kinds.js'
import { cn } from '../../lib/utils.js'

export function ShikiSearchModal({ open, onClose, initialQuery = '', onPick, purpose = 'season', onOpenConnection }) {
  const [query, setQuery] = useState(initialQuery)
  const [results, setResults] = useState([])
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(null)
  const controller = useRef(null)

  useEffect(() => {
    if (!open) return
    setQuery(initialQuery)
    setResults([])
    setError(null)
    setStatus('idle')
  }, [open, initialQuery])

  useEffect(() => () => controller.current?.abort(), [])

  const run = async (term = query) => {
    const value = term.trim()
    if (!value) return
    controller.current?.abort()
    controller.current = new AbortController()
    setStatus('loading')
    setError(null)
    try {
      const data = await searchShikimori(value, { signal: controller.current.signal })
      setResults(data)
      setStatus('done')
    } catch (err) {
      if (err?.name === 'AbortError') return
      setError(err instanceof ShikimoriError
        ? { message: err.message, hint: err.detail }
        : { message: 'Не удалось выполнить поиск.', hint: '' })
      setStatus('error')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Поиск на Shikimori"
      subtitle={purpose === 'meta' ? 'Подставит постер в текущий сезон и заполнит жанры и описание, если они пусты.' : 'Найдёт постер и параметры конкретного сезона.'}
      icon={ScanSearch}
      footer={<p className="text-[0.7rem] leading-relaxed text-faint">Результаты кешируются на 24 часа. Изображения загружаются через ваш Worker-прокси.</p>}
    >
      <form
        onSubmit={(event) => { event.preventDefault(); run() }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input
            className="input !pl-9"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Например, Фрирен"
            data-autofocus
            maxLength={200}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={status === 'loading' || !query.trim()}>
          {status === 'loading' ? <LoaderCircle size={16} className="animate-spin" /> : <Search size={16} />}
          Найти
        </button>
      </form>

      {status === 'loading' ? (
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((row) => <div key={row} className="skeleton h-[76px] rounded-2xl" />)}
        </div>
      ) : null}

      {shikiDisabled() ? (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber/25 bg-amber/[0.07] p-2.5 text-[0.72rem] leading-relaxed">
          <TriangleAlert size={14} className="mt-0.5 shrink-0 text-amber" />
          <div>
            <b>Поиск на Shikimori отключён.</b> Приложение открыто как локальный файл, а запросы должен
            выполнять Worker. Разверните его один раз (см. UPDATE.md) и вставьте адрес в «Подключение» —
            после этого поиск заработает и здесь.
          </div>
        </div>
      ) : null}

      {status === 'error' ? (
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-rose/30 bg-rose/10 p-3.5 text-sm">
          <TriangleAlert size={18} className="mt-0.5 shrink-0 text-rose" />
          <div className="min-w-0">
            <p className="font-semibold">Shikimori недоступен</p>
            <p className="mt-0.5 break-words text-[0.8rem] text-muted">{error?.message || error}</p>
            {error?.hint ? <p className="mt-1 break-words text-[0.7rem] leading-relaxed text-faint">{error.hint}</p> : null}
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

      {status === 'done' && !results.length ? (
        <p className="mt-6 text-center text-sm text-muted">Ничего не найдено. Попробуйте другое название.</p>
      ) : null}

      <div className="mt-3 space-y-2">
        {results.map((result) => (
          <button
            key={result.id}
            type="button"
            onClick={() => { onPick(result); onClose() }}
            className={cn(
              'group flex w-full items-center gap-3 rounded-2xl border border-line bg-black/[0.12] p-2.5 text-left transition-all duration-200 hover:border-brand/40 hover:bg-brand/[0.07] light:bg-white/60',
            )}
          >
            <Poster src={result.thumb || result.poster} title={result.title} className="h-[64px] w-[46px] shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-display text-[0.86rem] font-bold">{result.title}</span>
                <CircleCheck size={13} className="shrink-0 text-mint opacity-0 transition group-hover:opacity-100" />
              </div>
              <div className="mt-0.5 truncate text-[0.7rem] text-faint">{result.originalTitle}</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.66rem] text-muted">
                <span className="rounded bg-white/5 px-1.5 py-0.5">{kindLabel(result.kind)}</span>
                {result.episodes ? <span>{result.episodes} эп.</span> : null}
                {result.duration ? <span>{result.duration} мин</span> : null}
                {result.genres ? <span className="truncate">{result.genres}</span> : null}
              </div>
            </div>
          </button>
        ))}
      </div>
    </Modal>
  )
}
