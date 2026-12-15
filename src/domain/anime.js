import { SHIKI_PROXY_URL } from '../config.js'
import { VIBE_SCALE_VERSION, migrateVibeValue, scaleOf } from '../data/vibe.js'
import { migrateDraftVibe } from './vibeMigration.js'
import { computeScores } from './scoring.js'
import { totalEpisodes, totalRewatches, baseMinutes } from './time.js'

export const BOOKMARK_KEYS = ['rescore', 'rewatch', 'essay']

const str = (value) => (value === null || value === undefined ? '' : String(value))
// Заметка считается содержательной, только если в ней есть видимый текст,
// картинка или разрыв строки. «<p></p>» и «<p><br></p>» — пустые.
export function hasNoteContent(html) {
  const value = str(html)
  if (!value.trim()) return false
  if (/<(img|hr)\b/i.test(value)) return true
  return value.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim().length > 0
}

// Новая заметка пустая, а в записи текст был → сохраняем старый текст.
// Это страховка от затирания и она срабатывает только при полной пустоте:
// осознанно стереть заметку можно, если в редакторе действительно что-то было
// (там появится предупреждение и кнопка «Очистить заметку»).
export function keepNotes(next, previous) {
  const incoming = str(next)
  if (!hasNoteContent(incoming) && hasNoteContent(previous)) return str(previous)
  return incoming
}
const numeric = (value, fallback = 0) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

export const isShikiPoster = (url) =>
  typeof url === 'string' &&
  /^https?:\/\/(?:[a-z0-9-]+\.)?shikimori\.(?:io|one|org|me)\/uploads\//i.test(url)

// В данных остаётся исходная ссылка Shikimori, а на экран она попадает через прокси:
// так смена адреса Worker не ломает уже сохранённые постеры.
export function posterSrc(url) {
  if (!url) return ''
  if (url.startsWith('data:')) return url
  if (!isShikiPoster(url)) return url
  try {
    return `${SHIKI_PROXY_URL}/img?url=${encodeURIComponent(url)}`
  } catch {
    return url
  }
}

export function normalizeSeason(raw, index = 0) {
  const season = raw && typeof raw === 'object' ? raw : {}
  return {
    ...season,
    num: numeric(season.num, index + 1),
    episodes: numeric(season.episodes),
    episodeDuration: numeric(season.episodeDuration),
    rewatchCount: numeric(season.rewatchCount),
    poster: str(season.poster),
    // id Shikimori нужен, чтобы при вставке сезона в середину данные
    // не переезжали по порядковому номеру (см. buildSyncSeasons).
    ...(season.shikiId ? { shikiId: str(season.shikiId) } : {}),
  }
}

// Импорт: не теряем ни одного известного поля, приводим только типы,
// на которых держатся сортировки, графики и формулы.
export function normalizeAnime(raw) {
  // Только копия. Миграция шкалы вайба — отдельная явная операция
  // (VibeMigrationModal): молча пересчитывать итоги при импорте нельзя.
  const anime = { ...raw }
  anime.id = str(raw?.id)
  anime.title = str(raw?.title)
  anime.poster = str(raw?.poster)
  anime.seasons = Array.isArray(raw?.seasons) ? raw.seasons.map(normalizeSeason) : []
  anime.episodes = numeric(raw?.episodes)
  anime.totalMinutes = numeric(raw?.totalMinutes)
  anime.rewatchCount = numeric(raw?.rewatchCount)
  for (const key of ['story', 'chars', 'anim', 'idea', 'vibe', 'avgScore', 'finalScore']) {
    anime[key] = numeric(raw?.[key])
  }
  anime.notes = str(raw?.notes)
  anime.synopsis = str(raw?.synopsis)
  anime.genres = str(raw?.genres)
  if ('bookmark' in (raw || {})) {
    anime.bookmark = BOOKMARK_KEYS.includes(raw.bookmark) ? raw.bookmark : null
  }
  anime.createdAt = numeric(raw?.createdAt, 0)
  anime.updatedAt = numeric(raw?.updatedAt, anime.createdAt)
  return anime
}

export function buildSeasonsFromCount(count, previous = []) {
  const size = Math.min(20, Math.max(1, Math.round(count)))
  return Array.from({ length: size }, (_, index) => normalizeSeason(previous[index], index))
}

// Сезон меняет только «сырые» счётчики. Если длительности серий нигде не
// заполнены, сохранённый totalMinutes не перезаписывается нулём.
export function deriveTotals(seasons, previousAnime = null) {
  const episodes = seasons.reduce((acc, season) => acc + numeric(season.episodes), 0)
  const rewatchCount = seasons.reduce((acc, season) => acc + numeric(season.rewatchCount), 0)
  const computed = seasons.reduce(
    (acc, season) => acc + numeric(season.episodes) * numeric(season.episodeDuration),
    0,
  )
  const legacy = previousAnime ? numeric(previousAnime.totalMinutes) : 0
  return {
    episodes,
    rewatchCount,
    totalMinutes: computed > 0 || !legacy ? computed : legacy,
  }
}

export function mainSeasonPoster(seasons) {
  const hit = seasons.find((season) => season.poster)
  return hit ? hit.poster : ''
}

export function withComputed(raw) {
  const anime = normalizeAnime(raw)
  const { avgScore, finalScore } = computeScores(anime)
  return { ...anime, avgScore, finalScore }
}

export function sortAnimes(list, mode) {
  const sorted = [...list]
  const byNewest = (a, b) => numeric(b.createdAt) - numeric(a.createdAt)
  const comparators = {
    date_desc: byNewest,
    date_asc: (a, b) => numeric(a.createdAt) - numeric(b.createdAt),
    avg_desc: (a, b) => numeric(b.avgScore) - numeric(a.avgScore) || byNewest(a, b),
    avg_asc: (a, b) => numeric(a.avgScore) - numeric(b.avgScore) || byNewest(a, b),
    final_desc: (a, b) => numeric(b.finalScore) - numeric(a.finalScore) || byNewest(a, b),
    final_asc: (a, b) => numeric(a.finalScore) - numeric(b.finalScore) || byNewest(a, b),
  }
  return sorted.sort(comparators[mode] || byNewest)
}

export function matchesQuery(anime, query) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [anime.title, anime.genres, anime.synopsis]
    .some((field) => str(field).toLowerCase().includes(q))
}

export function findDuplicate(list, title, ignoreId = null) {
  const normalized = title.trim().toLowerCase()
  if (!normalized) return null
  return list.find((anime) => anime.id !== ignoreId && anime.title.trim().toLowerCase() === normalized) || null
}

export function inflationWarning(list) {
  const recent = [...list].sort((a, b) => numeric(b.createdAt) - numeric(a.createdAt)).slice(0, 10)
  return recent.length === 10 && recent.every((anime) => numeric(anime.finalScore) > 8)
}

export function topByAverage(list, count = 3) {
  return [...list]
    .sort((a, b) => numeric(b.avgScore) - numeric(a.avgScore) || numeric(b.finalScore) - numeric(a.finalScore))
    .slice(0, count)
}

export function createEmptyDraft() {
  return {
    title: '',
    poster: '',
    story: 5,
    chars: 5,
    anim: 5,
    idea: 5,
    // 1.0 — «без личного бонуса»: итог равен среднему баллу. Коэффициент
    // только усиливает оценку, по умолчанию ничего не добавляем.
    vibe: 1.0,
    notes: '',
    synopsis: '',
    genres: '',
    seasons: [normalizeSeason({ num: 1 })],
    bookmark: null,
  }
}

// Черновик из готовой записи. Если у записи нет метки текущей шкалы, вайб —
// это ещё старая «ставка» 1.0–2.0: переводим её той же формулой, что и при
// миграции базы (domain/vibeMigration → data/vibe). Метку ставим сразу, чтобы
// повторное открытие редактора не пересчитало значение второй раз.
// Всю базу при этом не трогаем: пересчёт происходит только в открытой записи.
export function draftFromAnime(anime) {
  const vibe = scaleOf(anime) === VIBE_SCALE_VERSION ? anime.vibe : migrateVibeValue(anime)
  return {
    title: anime.title,
    poster: anime.poster,
    story: anime.story,
    chars: anime.chars,
    anim: anime.anim,
    idea: anime.idea,
    vibe,
    vibeScale: VIBE_SCALE_VERSION,
    notes: anime.notes,
    synopsis: anime.synopsis,
    genres: anime.genres,
    seasons: anime.seasons.length ? anime.seasons.map(normalizeSeason) : [normalizeSeason({ num: 1 })],
    bookmark: anime.bookmark ?? null,
  }
}

export function draftToAnime(draft, { id, createdAt, previous } = {}) {
  const scores = computeScores(draft)
  const seasons = draft.seasons.map(normalizeSeason)
  const totals = deriveTotals(seasons, previous)
  const anime = normalizeAnime({
    ...(previous || {}),
    id: id || String(Date.now()),
    title: draft.title.trim(),
    poster: mainSeasonPoster(seasons) || draft.poster || '',
    seasons,
    episodes: totals.episodes || totalEpisodes(previous) || 0,
    totalMinutes: totals.totalMinutes,
    rewatchCount: totals.rewatchCount || totalRewatches(previous) || 0,
    story: draft.story,
    chars: draft.chars,
    anim: draft.anim,
    idea: draft.idea,
    vibe: Math.min(1.5, Math.max(1, Number(draft.vibe) || 1)),
    vibeScale: VIBE_SCALE_VERSION,
    // Пустой HTML («<p></p>») не должен затирать сохранённую заметку:
    // редактор может открыться пустым при сбое синхронизации — и тогда
    // одно нажатие «Сохранить» уничтожало текст, которого человек не касался.
    notes: draft.notesForce ? str(draft.notes) : keepNotes(draft.notes, previous?.notes),
    synopsis: draft.synopsis.trim(),
    genres: draft.genres.trim(),
    bookmark: draft.bookmark ?? null,
    createdAt: createdAt || Date.now(),
    updatedAt: Date.now(),
    ...scores,
  })
  return anime
}

export function isMeaningfulDraft(draft) {
  if (!draft) return false
  return Boolean(
    (draft.title && String(draft.title).trim()) ||
    (draft.notes && String(draft.notes).replace(/<[^>]+>/g, '').trim()) ||
    (draft.synopsis && String(draft.synopsis).trim()) ||
    (draft.genres && String(draft.genres).trim()) ||
    (draft.poster && String(draft.poster).trim()) ||
    (Array.isArray(draft.seasons) && draft.seasons.some((season) =>
      Number(season?.episodes) || Number(season?.episodeDuration) || Number(season?.rewatchCount) || season?.poster)),
  )
}

export function legacyDraftToForm(value) {
  const base = createEmptyDraft()
  if (!value || typeof value !== 'object') return base
  const source = migrateDraftVibe(value)
  const seasonCount = Array.isArray(source.seasons) ? source.seasons.length : 0
  return {
    ...base,
    title: str(value.title),
    poster: str(value.poster),
    story: numeric(source.story, 5),
    chars: numeric(source.chars, 5),
    anim: numeric(source.anim, 5),
    idea: numeric(source.idea, 5),
    vibe: numeric(source.vibe, 1),
    notes: str(source.notes),
    synopsis: str(source.synopsis),
    genres: str(source.genres),
    seasons: seasonCount
      ? buildSeasonsFromCount(seasonCount, value.seasons.map(normalizeSeason))
      : base.seasons,
    bookmark: BOOKMARK_KEYS.includes(source.bookmark) ? source.bookmark : null,
  }
}

export function animeSnapshot(anime) {
  return { base: baseMinutes(anime), episodes: totalEpisodes(anime) }
}
