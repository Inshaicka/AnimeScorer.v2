import { useState } from 'react'
import { CalendarDays, Clapperboard, Eye, Pencil, RotateCw, Sparkles, Timer, Trash2 } from 'lucide-react'
import { Modal } from '../ui/Modal.jsx'
import { Poster } from '../ui/Poster.jsx'
import { Ring } from '../ui/Ring.jsx'
import { Radar } from '../ui/Radar.jsx'
import { BookmarkButtons, BOOKMARK_META } from './BookmarkButtons.jsx'
import { displayScore, scoreTone } from '../../domain/scoring.js'
import { formatMinutes, totalEpisodes, totalRewatches, watchTime } from '../../domain/time.js'
import { formatDate } from '../../lib/utils.js'
import { sanitizeNote } from '../../lib/html.js'

export function AnimeDetail({ anime, open, onClose, onEdit, onDelete, onBookmark }) {
  const [notesOpen, setNotesOpen] = useState(false)
  if (!anime) return null
  const tone = scoreTone(anime.avgScore)
  const time = watchTime(anime)
  const poster = anime.poster || anime.seasons?.[0]?.poster || ''
  const genres = String(anime.genres || '').split(',').map((g) => g.trim()).filter(Boolean)
  const noteHtml = sanitizeNote(anime.notes)

  return (
    <Modal
      open={open}
      onClose={() => { setNotesOpen(false); onClose() }}
      title={anime.title}
      subtitle={`${anime.seasons?.length || 1} ${(anime.seasons?.length || 1) === 1 ? 'сезон' : 'сез.'} · добавлено ${formatDate(anime.createdAt)}`}
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button className="btn btn-soft" onClick={() => onEdit(anime)}><Pencil size={14} /> Редактировать</button>
            <button className="btn btn-ghost text-rose" onClick={() => onDelete(anime)}><Trash2 size={14} /> Удалить</button>
          </div>
          <button className="btn btn-primary" onClick={onClose}>Готово</button>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[168px_minmax(0,1fr)]">
        <div>
          <Poster src={poster} title={anime.title} className="aspect-[2/3] w-full rounded-2xl border border-line" eager />
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-line px-2 py-1.5">
            <span className="text-[0.62rem] text-faint">Закладка</span>
            <BookmarkButtons value={anime.bookmark} onChange={(value) => onBookmark(anime, value)} />
          </div>
          {anime.bookmark ? (
            <p className="mt-1 text-center text-[0.62rem]" style={{ color: BOOKMARK_META[anime.bookmark].color }}>
              {BOOKMARK_META[anime.bookmark].label}
            </p>
          ) : null}
        </div>

        <div className="min-w-0 space-y-3">
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-black/15 p-3 light:bg-white/50">
            <Ring value={anime.avgScore} size={82} stroke={7} tone={tone}>
              <div className="text-center">
                <div className={`font-display text-xl font-extrabold tabular-nums score-${tone}`}>{displayScore(anime.avgScore)}</div>
                <div className="text-[0.5rem] uppercase tracking-wider text-faint">средний</div>
              </div>
            </Ring>
            <div className="min-w-0 flex-1 space-y-1.5">
              <ScoreRow label="Итог с вайбом" value={displayScore(anime.finalScore)} accent />
              <ScoreRow label="Вайб" value={`×${Number(anime.vibe).toFixed(1)}`} />
              <ScoreRow label="Процент" value={`${Math.round((anime.finalScore / 10) * 100)}%`} />
            </div>
            <div className="hidden text-muted sm:block"><Radar anime={anime} size={82} /></div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Fact icon={Clapperboard} label="Серии" value={`${totalEpisodes(anime)} эп.`} />
            <Fact icon={Timer} label="Без повторов" value={formatMinutes(time.baseMinutes)} />
            <Fact icon={RotateCw} label="Пересмотры" value={`${totalRewatches(anime)}`} />
            <Fact icon={Eye} label="Всего" value={formatMinutes(time.allMinutes)} />
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-center">
            {[['story', 'Сюжет'], ['chars', 'Перс.'], ['anim', 'Анимация'], ['idea', 'Идея']].map(([key, label]) => (
              <div key={key} className="rounded-lg border border-line bg-black/10 py-1.5 light:bg-white/50">
                <div className="font-display text-[0.82rem] font-bold tabular-nums">{anime[key]}</div>
                <div className="text-[0.56rem] text-faint">{label}</div>
              </div>
            ))}
          </div>

          {genres.length ? (
            <div className="flex flex-wrap gap-1">
              {genres.map((genre) => <span key={genre} className="rounded-full border border-line px-2 py-0.5 text-[0.64rem] text-muted">{genre}</span>)}
            </div>
          ) : null}

          {Array.isArray(anime.shikimoriTags) && anime.shikimoriTags.length ? (
            <div>
              <div className="field-label !mb-1">Жанры Shikimori</div>
              <div className="flex flex-wrap gap-1">{anime.shikimoriTags.map((tag) => <span key={tag} className="rounded-full border border-brand/20 bg-brand/5 px-2 py-0.5 text-[0.64rem] text-muted">{tag}</span>)}</div>
            </div>
          ) : null}

          {Array.isArray(anime.anilistTags) && anime.anilistTags.length ? (
            <div>
              <div className="field-label !mb-1">Теги AniList</div>
              <div className="flex flex-wrap gap-1">{anime.anilistTags.map((tag) => <span key={tag} className="rounded-full border border-sky/20 bg-sky/5 px-2 py-0.5 text-[0.64rem] text-muted">{tag}</span>)}</div>
            </div>
          ) : null}

          {anime.seasons?.length ? (
            <div className="space-y-1">
              <div className="field-label !mb-1"><Clapperboard size={11} /> Сезоны</div>
              {anime.seasons.map((season) => (
                <div key={season.num} className="flex items-center gap-2 rounded-lg border border-line bg-black/10 px-2 py-1 text-[0.68rem] light:bg-white/50">
                  <span className="font-bold text-brand">{season.num}</span>
                  <span className="text-muted">{season.episodes || 0} эп.</span>
                  <span className="text-muted">{season.episodeDuration || 0} мин</span>
                  {season.rewatchCount ? <span className="text-sky">×{season.rewatchCount}</span> : null}
                  {season.poster ? <span className="ml-auto text-[0.58rem] text-faint">постер</span> : null}
                </div>
              ))}
            </div>
          ) : null}

          {anime.synopsis ? (
            <p className="scroll-thin max-h-44 overflow-y-auto whitespace-pre-line rounded-xl border border-line bg-black/10 p-2.5 text-[0.76rem] leading-relaxed text-muted light:bg-white/50">{anime.synopsis}</p>
          ) : null}
        </div>
      </div>

      {anime.seasons?.some((season) => season.poster) ? (
        <div className="mt-4">
          <div className="field-label"><Sparkles size={11} /> Постеры сезонов</div>
          <div className="scroll-thin flex gap-2 overflow-x-auto pb-1">
            {anime.seasons.filter((season) => season.poster).map((season) => (
              <Poster key={season.num} src={season.poster} title={`Сезон ${season.num}`} className="h-24 w-[66px] shrink-0 rounded-lg border border-line" />
            ))}
          </div>
        </div>
      ) : null}

      {noteHtml ? (
        <div className="mt-4">
          <button
            onClick={() => setNotesOpen((v) => !v)}
            className="field-label !mb-1.5 flex w-full items-center justify-between"
          >
            <span>Приватные заметки</span>
            <span className="normal-case tracking-normal text-brand">{notesOpen ? 'Скрыть' : 'Показать'}</span>
          </button>
          {notesOpen ? (
            <div className="note-html rounded-xl border border-line bg-black/15 p-3 text-[0.8rem] leading-relaxed light:bg-white/60" dangerouslySetInnerHTML={{ __html: noteHtml }} />
          ) : null}
        </div>
      ) : null}

      <p className="mt-4 flex items-center gap-1 text-[0.62rem] text-faint">
        <CalendarDays size={11} /> Обновлено {formatDate(anime.updatedAt, { withTime: true })}
      </p>
    </Modal>
  )
}

function ScoreRow({ label, value, accent = false }) {
  return (
    <div className="flex items-center justify-between gap-2 text-[0.7rem]">
      <span className="text-faint">{label}</span>
      <span className={`font-display font-bold tabular-nums ${accent ? 'text-brand' : ''}`}>{value}</span>
    </div>
  )
}

function Fact({ icon: Icon, label, value }) {
  return (
    <div className="rounded-xl border border-line bg-black/10 px-2 py-1.5 light:bg-white/50">
      <div className="flex items-center gap-1 text-[0.58rem] text-faint"><Icon size={10} /> {label}</div>
      <div className="mt-0.5 font-display text-[0.78rem] font-bold tabular-nums">{value}</div>
    </div>
  )
}
