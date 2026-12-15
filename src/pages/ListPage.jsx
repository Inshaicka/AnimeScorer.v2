import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Upload, Trash2, CloudUpload, ChevronDown, ListVideo, SearchX, Sparkles } from 'lucide-react'
import { PageHead } from '../components/ui/PageHead.jsx'
import { EmptyState } from '../components/ui/EmptyState.jsx'
import { ConfirmDialog } from '../components/ui/ConfirmDialog.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { Toolbar } from '../components/collection/Toolbar.jsx'
import { AnimeCard } from '../components/collection/AnimeCard.jsx'
import { AnimeDetail } from '../components/collection/AnimeDetail.jsx'
import { DriveModal } from '../components/collection/DriveModal.jsx'
import { BackupReminder, needsBackupReminder } from '../components/collection/BackupReminder.jsx'
import { useStoredState, useStoredNumber } from '../hooks/useStoredState.js'
import { canMoveToServer } from '../services/persistence.js'
import { HardDriveUpload, FileJson2, ArrowRightLeft } from 'lucide-react'
import { useDebounced } from '../hooks/useDebounced.js'
import { PAGE_SIZE } from '../config.js'
import { matchesQuery } from '../domain/anime.js'
import { applyFilters, genreCounts, hasActiveFilters, normalizeFilters, DEFAULT_FILTERS } from '../domain/listFilters.js'
import { exportFilename, serializeAnimes, validateBackup } from '../services/backup.js'
import { dateStamp, downloadFile, readFileAsText } from '../lib/utils.js'
import { cn } from '../lib/utils.js'

const LAST_BACKUP_KEY = 'lastDriveBackup'
const DISMISS_KEY = 'backupReminderDismissed'

// Сколько карточек уже открыто — переживает переключение вкладок и перезагрузку,
// чтобы позиция скролла восстанавливалась на той же высоте страницы.
const VISIBLE_KEY = 'listVisibleCount'
function readVisibleCount() {
  try {
    const value = Number(localStorage.getItem(VISIBLE_KEY))
    return Number.isFinite(value) && value >= PAGE_SIZE ? value : PAGE_SIZE
  } catch {
    return PAGE_SIZE
  }
}
let rememberedVisible = readVisibleCount()

export function ListPage({ animes, onEditAnime, onBookmark, onDelete, onImport, onClearAll, flushDraft, sync }) {
  const toast = useToast()
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebounced(query, 200)
  const [sort, setSort] = useStoredState('listSortMode', 'date_desc', { json: false })
  const [view, setView] = useStoredState('cardSize', 'default', { json: false })
  // Фильтры живут отдельно от сортировки и переживают перезагрузку:
  // возвращаясь к списку, вы видите ту же выборку, что оставили.
  const [rawFilters, setFilters] = useStoredState('listFilters', DEFAULT_FILTERS)
  const filters = useMemo(() => normalizeFilters(rawFilters), [rawFilters])
  const [visible, setVisibleStateState] = useState(() => rememberedVisible)
  const setVisible = (updater) => {
    setVisibleStateState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      rememberedVisible = next
      try { localStorage.setItem(VISIBLE_KEY, String(next)) } catch {}
      return next
    })
  }
  const [listScrollY, setListScrollY] = useStoredNumber('listScrollY')
  const [detail, setDetail] = useState(null)
  const [driveOpen, setDriveOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [importPreview, setImportPreview] = useState(null)
  const [importError, setImportError] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const importRef = useRef(null)
  const restored = useRef(false)
  const [lastBackup, setLastBackup] = useState(() => {
    try { return localStorage.getItem(LAST_BACKUP_KEY) || '' } catch { return '' }
  })
  const [dismissedOn, setDismissedOn] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) || '' } catch { return '' }
  })

  const searched = useMemo(
    () => animes.filter((anime) => matchesQuery(anime, debouncedQuery)),
    [animes, debouncedQuery],
  )
  const filtered = useMemo(
    () => applyFilters(searched, { ...filters, sort }),
    [searched, filters, sort],
  )
  const genres = useMemo(() => genreCounts(searched), [searched])

  const filtersChanged = useRef(false)
  useEffect(() => {
    if (!filtersChanged.current) {
      filtersChanged.current = true
      return
    }
    setVisible(PAGE_SIZE)
  }, [debouncedQuery, sort, view, filters.genre, filters.score, filters.bookmark])

  // Скролл восстанавливаем после раскладки: ждём кадр, на котором высота
  // документа уже достаточна, иначе браузер обрежет scrollTo.
  useEffect(() => {
    if (restored.current || !listScrollY) return
    restored.current = true
    let frame = 0
    let tries = 0
    const tick = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      if (Math.abs(window.scrollY - listScrollY) <= 2 || tries >= 20) return
      window.scrollTo({ top: Math.min(listScrollY, max), behavior: 'instant' })
      // Документ ещё не дорос до нужной высоты — раскрываем ещё одну порцию карточек.
      if (max < listScrollY && window.scrollY >= max - 2) {
        setVisible((count) => count + PAGE_SIZE)
      }
      tries += 1
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [listScrollY])

  // Сохраняем позицию только пока список реально на экране. При переходе на
  // другую вкладку документ сжимается, браузер «прижимает» scrollY к нулю,
  // и без этой проверки сохранённая позиция затиралась бы на 133 px.
  const lastSavedY = useRef(listScrollY)
  useEffect(() => {
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const grid = document.getElementById('anime-grid')
        if (!grid || !grid.isConnected) return
        lastSavedY.current = window.scrollY || 0
        try { localStorage.setItem('listScrollY', String(lastSavedY.current)) } catch {}
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
      try {
        if (lastSavedY.current > 0) localStorage.setItem('listScrollY', String(lastSavedY.current))
      } catch {}
    }
  }, [])

  useEffect(() => {
    if (detail && !animes.some((anime) => anime.id === detail.id)) setDetail(null)
    if (detail) setDetail(animes.find((anime) => anime.id === detail.id) || null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animes])

  const showReminder = needsBackupReminder(animes.length, lastBackup, dismissedOn)

  const handleExport = () => {
    if (!animes.length) {
      toast.warning('Коллекция пуста — экспортировать нечего.')
      return
    }
    downloadFile(exportFilename(), serializeAnimes(animes))
    toast.success(`Экспортировано ${animes.length} тайтлов`, { title: exportFilename() })
  }

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setImportError(null)
    try {
      const text = await readFileAsText(file)
      let raw
      try { raw = JSON.parse(text) } catch { throw new Error('Файл не является корректным JSON.') }
      const validation = validateBackup(raw)
      if (!validation.valid.length) throw new Error(validation.error || 'Не найдено ни одного аниме.')
      setImportPreview({ ...validation, count: validation.valid.length })
    } catch (error) {
      setImportError(error.message)
      toast.error(error.message, { title: 'Импорт отклонён' })
    }
  }

  const confirmImport = async () => {
    if (!importPreview) return
    try {
      await onImport(importPreview.valid)
      toast.success(`Импортировано ${importPreview.valid.length} тайтлов`, {
        title: importPreview.invalid ? `Пропущено записей: ${importPreview.invalid}` : 'Все записи на месте',
      })
      setImportPreview(null)
      setVisible(PAGE_SIZE)
    } catch (error) {
      toast.error(error.message || 'Не удалось записать импорт.')
    }
  }

  const dismissReminder = () => {
    const today = dateStamp()
    setDismissedOn(today)
    try { localStorage.setItem(DISMISS_KEY, today) } catch {}
  }

  const markBackupDone = () => {
    const today = dateStamp()
    setLastBackup(today)
    setDismissedOn('')
    try {
      localStorage.setItem(LAST_BACKUP_KEY, today)
      localStorage.setItem(DISMISS_KEY, '')
    } catch {}
  }

  const openDetail = (anime) => setDetail(anime)
  const gridClass = view === 'compact'
    ? 'grid gap-1.5'
    : view === 'gallery'
      ? 'grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'
      : 'grid gap-2.5 lg:grid-cols-2'

  return (
    <div className="anim-page">
      <PageHead
        eyebrow="Коллекция"
        icon={ListVideo}
        title="Мой топ"
        description={`${animes.length} тайтлов в базе. Поиск, сортировка и три режима отображения — всё сохраняется между сессиями.`}
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <button className="btn btn-soft" onClick={() => importRef.current?.click()}><Upload size={15} /> Импорт</button>
            <button className="btn btn-soft" onClick={handleExport}><Download size={15} /> Экспорт</button>
            <button className="btn btn-soft" onClick={() => setDriveOpen(true)}><CloudUpload size={15} /> Drive</button>
            <button className="btn btn-danger" onClick={() => setClearOpen(true)} aria-label="Очистить всё"><Trash2 size={15} /><span className="sm:inline">Очистить</span></button>
          </div>
        }
      />
      <input ref={importRef} type="file" accept="application/json,.json" className="hidden" onChange={handleImportFile} />

      {canMoveToServer() ? (
        <div className="mb-4 rounded-2xl border border-amber/30 bg-amber/[0.08] p-3">
          <div className="flex items-start gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber/15 text-amber"><HardDriveUpload size={15} /></span>
            <div className="min-w-0">
              <p className="text-[0.8rem] font-semibold">Вы открыли файл напрямую — это резервный режим</p>
              <p className="text-[0.72rem] text-muted">
                Chrome может стереть базу такого файла при закрытии. Для постоянного хранения откройте <b>AnimeScorer.bat → [2]</b>
                {' '}(http://localhost:5199) и перенесите коллекцию одним из способов:
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[0.7rem]">
                <button className="btn btn-soft !px-2 !py-1 text-[0.7rem]" onClick={handleExport}><FileJson2 size={13} /> 1. Экспорт сюда</button>
                <ArrowRightLeft size={14} className="text-faint" />
                <span className="rounded-md bg-panel px-2 py-1 font-medium">2. На localhost: Импорт</span>
              </div>
              <p className="mt-2 text-[0.68rem] text-faint">
                Копировать базу между адресами браузер не даёт — только через JSON. После импорта на localhost этот файл можно оставить как запасной вход.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {showReminder ? (
        <div className="mb-4">
          <BackupReminder count={animes.length} onBackup={() => setDriveOpen(true)} onDismiss={dismissReminder} />
        </div>
      ) : null}

      {importError ? (
        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-rose/30 bg-rose/[0.08] p-3 text-[0.78rem]">
          <SearchX size={16} className="mt-0.5 shrink-0 text-rose" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Импорт не выполнен</p>
            <p className="text-muted">{importError}</p>
          </div>
          <button onClick={() => setImportError(null)} className="text-faint hover:text-ink">✕</button>
        </div>
      ) : null}

      <Toolbar
        query={query}
        onQuery={setQuery}
        sort={sort}
        onSort={setSort}
        view={view}
        onView={setView}
        count={filtered.length}
        total={animes.length}
        filters={filters}
        onFilters={setFilters}
        genreCounts={genres}
      />

      {!animes.length ? (
        <EmptyState
          icon={Sparkles}
          title="Коллекция пока пуста"
          description="Оцените первый тайтл — появятся статистика, эталоны и напоминания о бэкапе. Можно и сразу импортировать старый JSON."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn btn-primary" onClick={() => { window.location.hash = '#/home' }}><Sparkles size={15} /> Оценить тайтл</button>
              <button className="btn btn-soft" onClick={() => importRef.current?.click()}><Upload size={15} /> Импорт JSON</button>
            </div>
          }
        />
      ) : !filtered.length ? (
        <EmptyState
          icon={SearchX}
          title="Ничего не найдено"
          description={
            hasActiveFilters(filters)
              ? `Под фильтры не попал ни один тайтл${debouncedQuery ? ` с запросом «${debouncedQuery}»` : ''}. Часто это значит, что жанр и диапазон балла друг с другом не встречаются.`
              : `По запросу «${debouncedQuery}» нет совпадений. Поиск идёт по названию, жанрам и описанию.`
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {debouncedQuery ? <button className="btn btn-soft" onClick={() => setQuery('')}>Сбросить поиск</button> : null}
              {hasActiveFilters(filters) ? (
                <button className="btn btn-soft" onClick={() => setFilters({ genre: 'all', score: 'all', bookmark: null })}>
                  Сбросить фильтры
                </button>
              ) : null}
            </div>
          }
        />
      ) : (
        <>
          <div id="anime-grid" className={gridClass}>
            {filtered.slice(0, visible).map((anime) => (
              <AnimeCard
                key={anime.id}
                anime={anime}
                mode={view}
                onOpen={openDetail}
                onEdit={onEditAnime}
                onDelete={setDeleteTarget}
                onBookmark={onBookmark}
              />
            ))}
          </div>
          {filtered.length > visible ? (
            <div className="mt-5 flex flex-col items-center gap-2">
              <button className="btn btn-soft !px-5" onClick={() => setVisible((count) => count + PAGE_SIZE)}>
                <ChevronDown size={15} /> Показать ещё {Math.min(PAGE_SIZE, filtered.length - visible)}
              </button>
              <span className={cn('text-[0.68rem] tabular-nums text-faint')}>Показано {Math.min(visible, filtered.length)} из {filtered.length}</span>
            </div>
          ) : (
            <p className="mt-5 text-center text-[0.68rem] text-faint">Это все {filtered.length} тайтлов</p>
          )}
        </>
      )}

      <AnimeDetail
        anime={detail}
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        onEdit={(anime) => { setDetail(null); onEditAnime(anime) }}
        onDelete={(anime) => { setDetail(null); setDeleteTarget(anime) }}
        onBookmark={onBookmark}
      />

      <DriveModal open={driveOpen} onClose={() => setDriveOpen(false)} animes={animes} onSuccess={markBackupDone} onBeforeUpload={flushDraft} sync={sync} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDelete(deleteTarget.id)
            toast.info(`«${deleteTarget.title}» удалён`)
          }
          setDeleteTarget(null)
        }}
        title="Удалить тайтл?"
        description={deleteTarget ? `«${deleteTarget.title}» будет удалён из коллекции. Это действие нельзя отменить — при сомнениях сначала сделайте экспорт.` : ''}
        confirmLabel="Удалить"
      />

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={async () => {
          try {
            await onClearAll()
            toast.info('Коллекция очищена')
            setClearOpen(false)
          } catch (error) {
            toast.error(error.message)
          }
        }}
        title="Очистить всю коллекцию?"
        description="Все тайтлы, оценки, сезоны и заметки будут удалены из IndexedDB. Отменить это невозможно. Если сомневаетесь — сначала сделайте экспорт JSON."
        confirmLabel={`Удалить всё (${animes.length})`}
      >
        <p className="mt-2 flex items-center gap-1.5 rounded-lg border border-amber/25 bg-amber/[0.06] px-2.5 py-2 text-[0.72rem] text-amber">
          <Download size={12} /> Экспорт доступен кнопкой рядом с импортом.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(importPreview)}
        onClose={() => setImportPreview(null)}
        onConfirm={confirmImport}
        danger={false}
        title="Импортировать бэкап?"
        confirmLabel={`Заменить коллекцию (${importPreview?.valid.length || 0})`}
        description={`В файле найдено ${importPreview?.valid.length || 0} корректных тайтлов. Текущая коллекция (${animes.length}) будет заменена.`}
      >
        {importPreview?.invalid ? (
          <p className="mt-2 rounded-lg border border-amber/25 bg-amber/[0.06] px-2.5 py-2 text-[0.72rem] text-amber">
            {importPreview.invalid} записей пропущено: нет id, названия или оценок. Постеры и сезоны сохраняются как есть.
          </p>
        ) : (
          <p className="mt-2 text-[0.72rem] text-faint">Все записи прошли проверку: id, название, критерии и вайб на месте.</p>
        )}
      </ConfirmDialog>
    </div>
  )
}
