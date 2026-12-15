import { useCallback, useState } from 'react'
import { useHashRoute } from './hooks/useHashRoute.js'
import { useTheme } from './hooks/useTheme.js'
import { useAnimeStore } from './hooks/useAnimeStore.js'
import { flushPendingDraft } from './domain/draftBus.js'
import { useScrollMemory } from './hooks/useScrollMemory.js'
import { ToastProvider, useToast } from './components/ui/Toast.jsx'
import { Sidebar } from './components/layout/Sidebar.jsx'
import { BottomTabs } from './components/layout/BottomTabs.jsx'
import { MobileHeader } from './components/layout/MobileHeader.jsx'
import { ScoreForm } from './components/editor/ScoreForm.jsx'
import { ListPage } from './pages/ListPage.jsx'
import { CriteriaPage } from './pages/CriteriaPage.jsx'
import { BenchmarksPage } from './pages/BenchmarksPage.jsx'
import { StatsPage } from './pages/StatsPage.jsx'
import { AdminPage } from './pages/AdminPage.jsx'
import { AnimeDetail } from './components/collection/AnimeDetail.jsx'
import { draftToAnime } from './domain/anime.js'
import { buildStats } from './domain/stats.js'
import { LoaderCircle, TriangleAlert, Database } from 'lucide-react'
import { VibeMigrationModal } from './components/collection/VibeMigrationModal.jsx'
import { ConnectionDialog } from './components/editor/ConnectionDialog.jsx'
import { SyncStatus } from './components/layout/SyncStatus.jsx'
import { useSync } from './hooks/useSync.js'
import { IS_FILE_PROTOCOL } from './config.js'
import { needsVibeMigration, readMigrationFlag, writeMigrationFlag } from './domain/vibeMigration.js'
import { VIBE_SCALE_VERSION } from './data/vibe.js'

const LIST_SKIP = ['list']

function Shell() {
  const toast = useToast()
  const [route, navigate] = useHashRoute()
  const [theme, toggleTheme] = useTheme()
  const { animes, status, error, restoredFrom, seeded, upsert, remove, replaceAll, applyShikimoriTags, applyMetadata, clear, clearSeed, migrateVibes } = useAnimeStore()
  // Синхронизация включается только в серверном режиме (localhost / домен):
  // в file:// локальный сервер недоступен, и молчаливых ошибок быть не должно.
  const sync = useSync({ animes, replaceAll, status, seed: seeded, onSeedCleared: clearSeed })
  const [editingId, setEditingId] = useState(null)
  const [benchmarkDetail, setBenchmarkDetail] = useState(null)
  const [migrationDismissed, setMigrationDismissed] = useState(
    () => typeof localStorage !== 'undefined' && Boolean(localStorage.getItem('animescorer_vibe_scale_v2')),
  )
  const [connectionOpen, setConnectionOpen] = useState(false)

  const legacyVibes = animes.some((anime) => anime.vibeScale !== VIBE_SCALE_VERSION)
  const showMigration = status === 'ready' && legacyVibes && !migrationDismissed
  // «Мой топ» восстанавливает скролл сам: он знает, сколько карточек показано.
  useScrollMemory(route, { skip: LIST_SKIP })

  const stats = buildStats(animes)

  const confirmMigration = useCallback(async (list) => {
    try {
      await migrateVibes(list)
      writeMigrationFlag()
      toast.success('Новая формула: ставка ÷ 2 + 0.5 → коэффициент 1.0–1.5', { title: 'Итоговые оценки пересчитаны' })
      setMigrationDismissed(true)
    } catch (err) {
      toast.error(err.message || 'Не удалось записать пересчёт.')
    }
  }, [migrateVibes, toast])

  const goHome = useCallback(() => {
    setEditingId(null)
    navigate('home')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [navigate])

  const editAnime = useCallback((anime) => {
    setEditingId(anime.id)
    navigate('home')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [navigate])

  const saveDraft = useCallback(async (draft, editing) => {
    const anime = draftToAnime(draft, {
      id: editing?.id,
      createdAt: editing?.createdAt,
      previous: editing || null,
    })
    await upsert(anime)
    setEditingId(null)
    navigate('list')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [upsert, navigate])

  const setBookmark = useCallback(async (anime, bookmark) => {
    try {
      await upsert({ ...anime, bookmark, updatedAt: Date.now() })
    } catch (err) {
      toast.error(err.message)
    }
  }, [upsert, toast])

  const deleteAnime = useCallback(async (id) => {
    try {
      // Метка удаления ставится до удаления записи: если облако вернёт её
      // при следующей синхронизации, метка не даст записи воскреснуть.
      sync.markDeleted(id)
      await remove(id)
      if (editingId === id) setEditingId(null)
    } catch (err) {
      toast.error(err.message)
    }
  }, [remove, editingId, toast, sync])

  const importAnimes = useCallback(async (list) => {
    // Импорт — осознанное действие пользователя: это его база, её можно
    // отправлять в облако (снимает seed-метку и сразу пушит).
    await replaceAll(list)
    await sync.confirmSeed()
    setEditingId(null)
  }, [replaceAll, sync])

  const clearAll = useCallback(async () => {
    await clear()
    setEditingId(null)
  }, [clear])

  const onOpenFromStats = useCallback((anime) => setBenchmarkDetail(anime), [])

  if (status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center bg-bg">
        <div className="flex flex-col items-center gap-3 text-muted">
          <LoaderCircle size={26} className="animate-spin text-brand" />
          <p className="text-sm">Открываем AnimeScorerDB…</p>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="grid min-h-dvh place-items-center bg-bg p-6">
        <div className="card max-w-md p-6 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose/15 text-rose"><TriangleAlert size={22} /></span>
          <h1 className="mt-3 font-display text-lg font-bold">Не удалось открыть базу</h1>
          <p className="mt-1 text-sm text-muted">{error}</p>
          <p className="mt-2 text-[0.72rem] text-faint">Приватный режим браузера может блокировать IndexedDB. Данные с сервера никуда не уходят.</p>
          <button className="btn btn-primary mt-4" onClick={() => window.location.reload()}>Попробовать снова</button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-bg">
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[420px] opacity-70"
        style={{ background: 'radial-gradient(50% 100% at 28% 0%, var(--glow-1), transparent 70%), radial-gradient(40% 90% at 82% 0%, var(--glow-2), transparent 70%)' }}
        aria-hidden
      />
      <Sidebar
        route={route}
        navigate={navigate}
        theme={theme}
        toggleTheme={toggleTheme}
        count={animes.length}
        average={stats.avgAverage}
        onConnection={() => setConnectionOpen(true)}
      />
      <MobileHeader theme={theme} toggleTheme={toggleTheme} onNew={goHome} showNew={route !== 'home'} onConnection={() => setConnectionOpen(true)} />

      <main className="relative z-10 sm:pl-[248px]">
        <div className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-5 sm:px-7 sm:pb-12 sm:pt-8">
          <div className="mb-3 flex items-center justify-end">
            <SyncStatus sync={sync} />
          </div>
          {error ? (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose/30 bg-rose/[0.08] px-3 py-2 text-[0.76rem]">
              <Database size={14} className="text-rose" /> {error}
            </div>
          ) : null}

          {route === 'home' ? (
            <ScoreForm
              animes={animes}
              editingId={editingId}
              onSave={saveDraft}
              onCancelEdit={() => setEditingId(null)}
              onRequestEdit={editAnime}
            />
          ) : null}
          {route === 'list' ? (
            <ListPage
              animes={animes}
              onEditAnime={editAnime}
              onBookmark={setBookmark}
              onDelete={deleteAnime}
              onImport={importAnimes}
              onClearAll={clearAll}
              flushDraft={flushPendingDraft}
              sync={sync}
            />
          ) : null}
          {route === 'criteria' ? <CriteriaPage /> : null}
          {route === 'benchmarks' ? <BenchmarksPage animes={animes} onOpen={editAnime} /> : null}
          {route === 'admin' ? <AdminPage animes={animes} onApply={applyShikimoriTags} onApplyMetadata={applyMetadata} /> : null}
          {route === 'stats' ? <StatsPage animes={animes} onOpen={onOpenFromStats} /> : null}
        </div>
      </main>

      <BottomTabs route={route} navigate={navigate} theme={theme} toggleTheme={toggleTheme} />

      {restoredFrom === 'localStorage' || restoredFrom === 'seed' ? (
        <div className="fixed inset-x-0 top-0 z-[70] flex justify-center p-3">
          <span className="rounded-full border border-amber/30 bg-[#1a1408]/95 px-3 py-1.5 text-[0.7rem] text-amber shadow-lg backdrop-blur">
            {restoredFrom === 'seed'
              ? 'Первый запуск: коллекция загружена из встроенной копии бэкапа'
              : 'База восстановлена из локального снимка после очистки IndexedDB'}
          </span>
        </div>
      ) : null}

      <ConnectionDialog
        open={connectionOpen}
        onClose={() => setConnectionOpen(false)}
        onChanged={() => window.location.reload()}
      />

      <VibeMigrationModal
        open={showMigration}
        animes={animes}
        onConfirm={confirmMigration}
        onSkip={() => { writeMigrationFlag(); setMigrationDismissed(true) }}
      />

      <AnimeDetail
        anime={benchmarkDetail}
        open={Boolean(benchmarkDetail)}
        onClose={() => setBenchmarkDetail(null)}
        onEdit={(anime) => { setBenchmarkDetail(null); editAnime(anime) }}
        onDelete={(anime) => { setBenchmarkDetail(null); deleteAnime(anime.id) }}
        onBookmark={setBookmark}
      />
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <Shell />
    </ToastProvider>
  )
}
