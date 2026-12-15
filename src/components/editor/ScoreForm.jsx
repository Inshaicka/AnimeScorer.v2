import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarDays, Clapperboard, ImagePlus, Lightbulb, ListChecks, LoaderCircle,
  RotateCw, Save, ScanSearch, Sparkles, Timer, Trash2, UsersRound, X, FileText,
} from 'lucide-react'
import { CriterionSlider, CRITERION_META } from './CriterionSlider.jsx'
import { VibeControl } from './VibeControl.jsx'
import { ScorePanel } from './ScorePanel.jsx'
import { SeasonManager } from './SeasonManager.jsx'
import { NotesEditor } from './NotesEditor.jsx'
import { PosterUploader } from './PosterUploader.jsx'
import { TopThree } from './TopThree.jsx'
import { Modal } from '../ui/Modal.jsx'
import { ConfirmDialog } from '../ui/ConfirmDialog.jsx'
import { useToast } from '../ui/Toast.jsx'
import { ShikiSearchModal } from './ShikiSearchModal.jsx'
import { SeasonSyncDialog } from './SeasonSyncDialog.jsx'
import { ConnectionDialog } from './ConnectionDialog.jsx'
import { computeScores, displayScore } from '../../domain/scoring.js'
import { SYNOPSIS_LIMIT, seasonPatchFromResult } from '../../services/shikimori.js'
import { formatMinutes, watchTime } from '../../domain/time.js'
import {
  createEmptyDraft, deriveTotals, draftFromAnime, findDuplicate, inflationWarning,
  isMeaningfulDraft, legacyDraftToForm,
} from '../../domain/anime.js'
import { subscribeDraftFlush } from '../../domain/draftBus.js'
import { MAX_SEASONS } from '../../config.js'
import { VIBE_SCALE_VERSION } from '../../data/vibe.js'

const ICONS = { story: FileText, chars: UsersRound, anim: Clapperboard, idea: Lightbulb }
const LOCAL_DRAFT = 'animescorer_draft'

const hasDraftContent = isMeaningfulDraft

export function ScoreForm({ animes, editingId, onSave, onCancelEdit, onRequestEdit }) {
  const toast = useToast()
  const editing = useMemo(() => animes.find((item) => item.id === editingId) || null, [animes, editingId])
  // Форму заполняем сразу при открытии на редактирование: если сделать это
  // в эффекте, первый рендер успевает отдать пустые заметки в NotesEditor
  // и тот навсегда остаётся пустым.
  const [form, setForm] = useState(() => (editing ? draftFromAnime(editing) : createEmptyDraft()))
  const [loaded, setLoaded] = useState(false)
  const [pendingDraft, setPendingDraft] = useState(null)
  const [shiki, setShiki] = useState(null)
  const [syncOpen, setSyncOpen] = useState(false)
  const [connectionOpen, setConnectionOpen] = useState(false)
  const [uploadTarget, setUploadTarget] = useState(null)
  const [preview, setPreview] = useState(null)
  const [saving, setSaving] = useState(false)
  // Явная очистка заметки: только в этом случае пустой редактор считается
  // решением пользователя, а не сбоем. Сбрасывается, как только снова печатают.
  const [notesForce, setNotesForce] = useState(false)
  const [confirmNew, setConfirmNew] = useState(false)
  const uploadRef = useRef(null)
  const saveDraft = useRef(null)

  // Ключ пересоздаёт редактор заметок при переходе «создание ↔ другая запись»,
  // чтобы в поле никогда не оставался HTML от предыдущего тайтла.
  const notesKey = editing ? editing.id : 'new'
  const scores = computeScores(form)
  const totals = deriveTotals(form.seasons, editing)
  const time = watchTime({ ...editing, seasons: form.seasons, totalMinutes: totals.totalMinutes })
  const seasonEpisodes = form.seasons.reduce((acc, season) => acc + (Number(season.episodes) || 0), 0)

  // Смена тайтла из «Мой топ» или «топ-3» — переключиться в режим редактирования.
  // Следим именно за id: пересохранение той же записи (bookmark, оценка) не должно
  // перетирать форму, в которой пользователь как раз печатает.
  const editingKey = editing?.id ?? null
  const lastEditingKey = useRef(editingKey)
  useEffect(() => {
    if (!loaded) return
    if (lastEditingKey.current === editingKey) return
    lastEditingKey.current = editingKey
    if (editing) {
      setForm(draftFromAnime(editing))
      setNotesForce(false)
      setPendingDraft(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingKey, loaded])

  useEffect(() => {
    if (loaded) return
    let raw = null
    try { raw = localStorage.getItem(LOCAL_DRAFT) } catch {}
    let legacy = null
    if (raw) {
      try { legacy = JSON.parse(raw) } catch { legacy = null }
    }
    if (legacy && hasDraftContent(legacy)) {
      if (editing) setForm(draftFromAnime(editing))
      else setPendingDraft(legacy)
    }
    setLoaded(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Автосохранение черновика: та же структура, что и в старой версии.
  const persistDraft = useCallback((draft) => {
    try {
      if (!hasDraftContent(draft)) {
        localStorage.removeItem(LOCAL_DRAFT)
        return
      }
      const legacyShape = {
        vibeScale: VIBE_SCALE_VERSION,
        title: draft.title,
        story: String(draft.story),
        chars: String(draft.chars),
        anim: String(draft.anim),
        idea: String(draft.idea),
        vibe: String(draft.vibe),
        notes: draft.notes,
        synopsis: draft.synopsis,
        genres: draft.genres,
        seasons: draft.seasons.map(({ num, episodes, episodeDuration, rewatchCount, poster }) => ({
          num, episodes, episodeDuration, rewatchCount, poster,
        })),
        poster: draft.poster,
        bookmark: draft.bookmark,
      }
      localStorage.setItem(LOCAL_DRAFT, JSON.stringify(legacyShape))
    } catch {
      // Если квота на base64-постер закончилась, черновик просто не обновится.
    }
  }, [])

  useEffect(() => {
    // Пока черновик не восстановлен или идёт редактирование сохранённого тайтла,
    // localStorage не трогаем — иначе можно затереть старый черновик пустой формой.
    if (!loaded || pendingDraft || editing) return
    clearTimeout(saveDraft.current)
    saveDraft.current = setTimeout(() => persistDraft(form), 700)
    return () => clearTimeout(saveDraft.current)
  }, [form, loaded, pendingDraft, editing, persistDraft])

  // Пока идёт правка сохранённого тайтла, localStorage не перезаписываем,
  // но по запросу из модалки Drive сразу сохраняем актуальную форму.
  const formRef = useRef(form)
  formRef.current = form
  const editingRef = useRef(editing)
  editingRef.current = editing
  useEffect(() => subscribeDraftFlush(() => {
    if (!editingRef.current) persistDraft(formRef.current)
  }), [persistDraft])

  const patch = (next) => setForm((current) => ({ ...current, ...next }))
  const resetForm = () => {
    setForm(createEmptyDraft())
    setNotesForce(false)
    try { localStorage.removeItem(LOCAL_DRAFT) } catch {}
  }

  const handleSave = async () => {
    const title = form.title.trim()
    if (!title) {
      toast.warning('Введите название — без него тайтл не сохранить.')
      return
    }
    const duplicate = findDuplicate(animes, title, editingId)
    if (duplicate) {
      toast.warning(`«${duplicate.title}» уже есть в коллекции.`, { title: 'Дубликат не сохранён', duration: 6000 })
      return
    }
    setSaving(true)
    try {
      await onSave({ ...form, notesForce }, editing)
      const nextList = inflationWarning(
        editing
          ? animes.map((item) => (item.id === editing.id ? { ...item, finalScore: scores.finalScore, createdAt: item.createdAt } : item))
          : [...animes, { finalScore: scores.finalScore, createdAt: Date.now() }],
      )
      toast.success(editing ? 'Изменения сохранены' : `«${title}» добавлен в коллекцию`, {
        title: `${displayScore(scores.finalScore)} · средний ${displayScore(scores.avgScore)}`,
      })
      if (nextList) {
        toast.warning('Последние 10 оценок выше 8 — возможно, стоит пересмотреть критерии.', {
          title: 'Инфляция оценок', duration: 8000,
        })
      }
      resetForm()
    } catch (error) {
      toast.error(error?.message || 'Не удалось записать в IndexedDB.')
    } finally {
      setSaving(false)
    }
  }

  const openUpload = (index) => {
    setUploadTarget(index)
    uploadRef.current?.click()
  }

  const onUploadFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || uploadTarget === null) return
    try {
      const { readFileAsDataURL } = await import('../../lib/utils.js')
      const { MAX_POSTER_SIZE } = await import('../../config.js')
      const dataUrl = await readFileAsDataURL(file, MAX_POSTER_SIZE)
      setForm((current) => ({
        ...current,
        seasons: current.seasons.map((season, index) => (index === uploadTarget ? { ...season, poster: dataUrl } : season)),
      }))
      toast.success(`Постер сезона ${uploadTarget + 1} загружен`)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setUploadTarget(null)
    }
  }

  const applyShikiHit = (result) => {
    if (!shiki) return
    const fillMeta = shiki.index === 0
    const metaEmpty = !form.genres.trim() && !form.synopsis.trim()
    setForm((current) => ({
      ...current,
      title: (current.title || '').trim() ? current.title : result.title,
      poster: shiki.index === 0 ? result.poster || current.poster : current.poster,
      genres: fillMeta && metaEmpty ? result.genres : current.genres,
      synopsis: fillMeta && metaEmpty ? result.description : current.synopsis,
      seasons: current.seasons.map((season, index) => {
        if (index !== shiki.index) return season
        const patchSeason = seasonPatchFromResult(result)
        return {
          ...season,
          episodes: season.episodes || patchSeason.episodes,
          episodeDuration: season.episodeDuration || patchSeason.episodeDuration,
          poster: result.poster || season.poster,
        }
      }),
    }))
    toast.success(shiki.index === 0 ? 'Данные первого сезона подставлены' : `Сезон ${shiki.index + 1}: постер и параметры подставлены`)
  }

  const startNew = () => {
    if (hasDraftContent(form)) {
      setConfirmNew(true)
      return
    }
    onCancelEdit?.()
    resetForm()
  }

  const restoreDraft = () => {
    if (pendingDraft) {
      setForm(legacyDraftToForm(pendingDraft))
      toast.info('Черновик восстановлен', { title: 'Продолжаем' })
    }
    setPendingDraft(null)
  }

  const discardDraft = () => {
    setPendingDraft(null)
    try { localStorage.removeItem(LOCAL_DRAFT) } catch {}
  }

  const clearAll = () => {
    resetForm()
    onCancelEdit?.()
    setConfirmNew(false)
  }

  if (!loaded) return null

  return (
    <div className="anim-page grid gap-5 xl:grid-cols-[minmax(0,1fr)_366px]">
      <div className="min-w-0 space-y-5">
        {pendingDraft ? (
          <div className="anim-pop flex flex-col gap-3 rounded-2xl border border-sky/30 bg-sky/[0.08] p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <RotateCw size={17} className="mt-0.5 shrink-0 text-sky" />
              <div>
                <p className="text-[0.82rem] font-semibold">Найден несохранённый черновик</p>
                <p className="text-[0.72rem] text-muted">
                  {pendingDraft.title ? `«${pendingDraft.title}» · ` : ''}оценки, сезоны и заметки сохранены автоматически.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <button className="btn btn-soft !py-1.5 text-[0.75rem]" onClick={discardDraft}>
                <X size={13} /> Удалить
              </button>
              <button className="btn btn-primary !py-1.5 text-[0.75rem]" onClick={restoreDraft}>
                <RotateCw size={13} /> Восстановить
              </button>
            </div>
          </div>
        ) : null}

        {editing ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand/[0.08] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2 text-[0.78rem]">
              <PencilPulse />
              <span className="truncate">Редактируется <b>{editing.title}</b></span>
            </div>
            <button className="btn btn-ghost !px-2 !py-1 text-[0.72rem]" onClick={() => { onCancelEdit?.(); resetForm(); setPendingDraft(null) }}>Выйти</button>
          </div>
        ) : null}

        <section className="card p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles size={15} className="text-brand" />
            <h2 className="font-display text-[0.95rem] font-bold">Оценка по критериям</h2>
            <span className="ml-auto hidden items-center gap-1 rounded-full border border-line px-2 py-1 text-[0.62rem] text-faint sm:flex">
              <ListChecks size={11} /> 4 критерия × вайб
            </span>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            {Object.keys(CRITERION_META).map((key) => (
              <CriterionSlider
                key={key}
                criterionKey={key}
                value={form[key]}
                icon={ICONS[key]}
                onChange={(value) => patch({ [key]: value })}
              />
            ))}
          </div>
          <div className="mt-3">
            <VibeControl value={form.vibe} onChange={(value) => patch({ vibe: value })} />
          </div>
        </section>

        <section className="card p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <ImagePlus size={15} className="text-brand" />
            <h2 className="font-display text-[0.95rem] font-bold">Тайтл и постер</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-[132px_minmax(0,1fr)]">
            <PosterUploader
              poster={form.poster}
              title={form.title}
              onChange={(poster) => patch({ poster })}
              onPreview={setPreview}
              onError={(message) => toast.error(message)}
            />
            <div className="space-y-3">
              <label className="block">
                <span className="field-label">Название</span>
                <input
                  className="input font-display !text-base font-bold"
                  value={form.title}
                  onChange={(event) => patch({ title: event.target.value })}
                  placeholder="Например, Провожающая в последний путь Фрирен"
                  maxLength={160}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-soft text-[0.76rem]" onClick={() => setShiki({ index: 0, query: form.title })}>
                  <ScanSearch size={14} /> Искать на Shikimori
                </button>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-line px-2.5 text-[0.66rem] text-faint">
                  <CalendarDays size={12} /> Автосохранение черновика
                </span>
              </div>
              <label className="block">
                <span className="field-label"><ListChecks size={11} /> Жанры <span className="normal-case tracking-normal text-faint">— через запятую, заполнятся из Shikimori</span></span>
                <input
                  className="input"
                  value={form.genres}
                  onChange={(event) => patch({ genres: event.target.value })}
                  placeholder="Драма, Фэнтези, Приключения"
                  maxLength={240}
                />
              </label>
              <label className="block">
                <span className="field-label"><FileText size={11} /> Краткое описание</span>
                <textarea
                  className="input min-h-[74px] resize-y"
                  value={form.synopsis}
                  onChange={(event) => {
                    if (event.target.value.length > SYNOPSIS_LIMIT) {
                      toast.warning(`Описание ограничено ${SYNOPSIS_LIMIT} символами.`)
                      patch({ synopsis: event.target.value.slice(0, SYNOPSIS_LIMIT) })
                      return
                    }
                    patch({ synopsis: event.target.value })
                  }}
                  placeholder="О чём тайтл — коротко, для себя"
                  maxLength={SYNOPSIS_LIMIT}
                />
                <span className={`mt-1 block text-right text-[0.62rem] tabular-nums ${form.synopsis.length > SYNOPSIS_LIMIT * 0.9 ? 'text-amber' : 'text-faint'}`}>
                  {form.synopsis.length} / {SYNOPSIS_LIMIT}
                </span>
              </label>
            </div>
          </div>
        </section>

        <section className="card p-4 sm:p-5">
          <SeasonManager
            seasons={form.seasons}
            onSync={() => setSyncOpen(true)}
            onChange={(seasons) => {
              patch({ seasons })
              // Подсказка появится только если есть серии, но ни у одной не указана
              // длительность: время просмотра будет нулевым, пока её не заполнить.
              const hasEpisodes = seasons.some((season) => Number(season.episodes) > 0)
              const hasAnyDuration = seasons.some((season) => Number(season.episodeDuration) > 0)
              if (hasEpisodes && !hasAnyDuration) {
                toast.info('Укажите длительность серии — без неё время просмотра останется нулевым.', { duration: 5000 })
              }
            }}
            onSearch={(index) => setShiki({ index, query: form.title })}
            onUpload={openUpload}
            onPreview={setPreview}
            totalMinutes={totals.totalMinutes}
            totalEpisodes={seasonEpisodes}
          />
          <input ref={uploadRef} type="file" accept="image/*" className="hidden" onChange={onUploadFile} />
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 sm:grid-cols-4">
            <MiniStat icon={Clapperboard} label="Серий" value={String(seasonEpisodes)} />
            <MiniStat icon={Timer} label="Без пересмотров" value={formatMinutes(totals.totalMinutes)} />
            <MiniStat icon={RotateCw} label="Пересмотры" value={String(totals.rewatchCount)} accent="var(--sky)" />
            <MiniStat icon={Sparkles} label="С пересмотрами" value={formatMinutes(time.allMinutes)} accent="var(--brand)" />
          </div>
          {!totals.totalMinutes && totals.episodes > 0 ? (
            <p className="mt-2 text-[0.66rem] text-amber">Укажите длительность серии — тогда посчитается время просмотра.</p>
          ) : null}
        </section>

        <section className="card p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LockIcon />
              <h2 className="font-display text-[0.95rem] font-bold">Приватные заметки</h2>
            </div>
            <span className="rounded-full bg-white/5 px-2 py-1 text-[0.62rem] text-faint">попадут в JSON</span>
          </div>
          <NotesEditor
            key={notesKey}
            value={form.notes}
            syncing={Boolean(editing)}
            onClear={() => setNotesForce(true)}
            onChange={(notes) => { setNotesForce(false); patch({ notes }) }}
          />
        </section>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" className="btn btn-ghost" onClick={startNew}>
            <Trash2 size={15} /> Новая оценка
          </button>
          <div className="flex gap-2">
            {editing ? (
              <button type="button" className="btn btn-soft flex-1 sm:flex-none" onClick={() => { onCancelEdit?.(); resetForm(); setPendingDraft(null) }}>
                Отмена
              </button>
            ) : null}
            <button type="button" className="btn btn-primary flex-1 !px-5 sm:flex-none" onClick={handleSave} disabled={saving}>
              {saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}
              {editing ? 'Сохранить изменения' : 'Сохранить в коллекцию'}
            </button>
          </div>
        </div>
      </div>

      <aside className="min-w-0 space-y-4">
        <div className="xl:sticky xl:top-6 xl:space-y-4">
          <ScorePanel values={form} avgScore={scores.avgScore} finalScore={scores.finalScore} />
          <TopThree list={animes} onEdit={onRequestEdit} onShowAll={() => { window.location.hash = '#/list' }} />
          <div className="hidden rounded-2xl border border-line p-3.5 text-[0.68rem] leading-relaxed text-faint xl:block">
            <b className="text-muted">Как считается:</b> средний балл четырёх критериев умножается на вайб-коэффициент.
            Ставка 1.0–2.0 превращается в коэффициент формулой (ставка × 10) // 2 / 10 + 0.5: 2.0 → ×1.5 (итог +50 %), 1.0 → ×1.0 (без бонуса).
          </div>
        </div>
      </aside>

      <ShikiSearchModal
        open={Boolean(shiki)}
        onClose={() => setShiki(null)}
        initialQuery={shiki?.query || ''}
        purpose={shiki?.index === 0 ? 'meta' : 'season'}
        onPick={applyShikiHit}
        onOpenConnection={() => setConnectionOpen(true)}
      />

      <SeasonSyncDialog
        open={syncOpen}
        onClose={() => setSyncOpen(false)}
        initialQuery={form.title}
        seasons={form.seasons}
        onApply={(seasons) => patch({ seasons })}
        onOpenConnection={() => setConnectionOpen(true)}
      />

      <ConnectionDialog
        open={connectionOpen}
        onClose={() => setConnectionOpen(false)}
        onChanged={() => {}}
      />

      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title={form.title || 'Постер'} size="lg"
        footer={<button className="btn btn-soft w-full" onClick={() => setPreview(null)}>Закрыть</button>}>
        {preview ? (
          <img src={preview.startsWith('data:') ? preview : preview} alt={form.title} className="mx-auto max-h-[62vh] rounded-2xl object-contain" />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={confirmNew}
        onClose={() => setConfirmNew(false)}
        onConfirm={clearAll}
        title="Начать новую оценку?"
        description="Несохранённый черновик и текущие значения формы будут удалены. Коллекция не изменится."
        confirmLabel="Очистить форму"
      />
    </div>
  )
}

function MiniStat({ icon: Icon, label, value, accent = 'var(--mint)' }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-black/15 px-2.5 py-2 light:bg-white/50">
      <Icon size={13} style={{ color: accent }} className="shrink-0" />
      <div className="min-w-0">
        <div className="truncate font-display text-[0.8rem] font-bold tabular-nums">{value}</div>
        <div className="truncate text-[0.6rem] text-faint">{label}</div>
      </div>
    </div>
  )
}

function LockIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-brand" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 1 1 8 0v4" />
    </svg>
  )
}

function PencilPulse() {
  return <span className="grid h-6 w-6 place-items-center rounded-md bg-brand/20 text-brand"><FileText size={12} /></span>
}
