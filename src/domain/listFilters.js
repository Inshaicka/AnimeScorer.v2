import { BENCHMARK_GENRES } from '../data/benchmarks.js'
import { matchGenres } from './benchmarks.js'

const numeric = (value) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

// Поля, по которым можно сортировать. Отдельно от видов (вкладки «Сюжет»,
// «Анимация»…) — вид отвечает за то, чем измеряем, сортировка — за направление.
export const SORT_FIELDS = [
  { value: 'date', label: 'Дата', title: 'По дате добавления' },
  { value: 'avg', label: 'Средний', title: 'По среднему баллу четырёх критериев' },
  { value: 'final', label: 'Итог', title: 'По итоговой оценке с вайбом' },
  { value: 'title', label: 'А-Я', title: 'По названию' },
  { value: 'minutes', label: 'Время', title: 'По времени просмотра' },
  { value: 'episodes', label: 'Серии', title: 'По количеству серий' },
]

const FIELDS = new Set(SORT_FIELDS.map((field) => field.value))

// Старый формат (date_desc / avg_asc) должен продолжать работать:
// он лежит в localStorage у пользователя с прошлых версий.
export function parseSort(sort) {
  const [field, dir] = String(sort || 'date_desc').split('_')
  return {
    field: FIELDS.has(field) ? field : 'date',
    dir: dir === 'asc' ? 'asc' : 'desc',
  }
}

export const serializeSort = ({ field, dir }) => `${field}_${dir}`
export const flipSort = (sort) => {
  const { field, dir } = parseSort(sort)
  return serializeSort({ field, dir: dir === 'desc' ? 'asc' : 'desc' })
}

const valueOf = (anime, field) => {
  switch (field) {
    case 'avg': return numeric(anime.avgScore)
    case 'final': return numeric(anime.finalScore)
    case 'minutes': return numeric(anime.totalMinutes)
    case 'episodes': return numeric(anime.episodes)
    case 'title': return String(anime.title || '')
    default: return numeric(anime.createdAt)
  }
}

export function sortByField(list, sort) {
  const { field, dir } = parseSort(sort)
  const desc = dir === 'desc'
  const sorted = [...list]
  sorted.sort((a, b) => {
    if (field === 'title') {
      const cmp = valueOf(a, field).localeCompare(valueOf(b, field), 'ru')
      return (desc ? -cmp : cmp) || numeric(b.createdAt) - numeric(a.createdAt)
    }
    const va = valueOf(a, field)
    const vb = valueOf(b, field)
    // desc: большее значение выше. asc: меньшее выше.
    const diff = desc ? vb - va : va - vb
    // Ровно одинаковые значения — свежие записи выше, как и раньше.
    return diff || numeric(b.createdAt) - numeric(a.createdAt)
  })
  return sorted
}

// Жанры для вкладок берём из тех же ключевых слов, что и «Эталоны»:
// в поле «Жанры» лежит свободный текст от Shikimori.
export const GENRE_TABS = BENCHMARK_GENRES.filter((genre) => genre.key !== 'other')

export function genreCounts(list) {
  const counts = new Map()
  for (const anime of list) {
    for (const key of matchGenres(anime)) {
      if (key === 'other') continue
      counts.set(key, (counts.get(key) || 0) + 1)
    }
  }
  return counts
}

// Вкладка «Все» не фильтрует, «Без жанра» — только записи без совпадений.
export function filterByGenre(list, genre) {
  if (!genre || genre === 'all') return list
  return list.filter((anime) => matchGenres(anime).includes(genre))
}

export const SCORE_RANGES = [
  { value: 'all', label: 'Любой балл', min: 0, max: 10 },
  { value: 'hi', label: '9–10', min: 9, max: 10 },
  { value: 'good', label: '7.5–8.9', min: 7.5, max: 8.99 },
  { value: 'mid', label: '6–7.4', min: 6, max: 7.49 },
  { value: 'low', label: 'ниже 6', min: 0, max: 5.99 },
]

const inRange = (value, range) => value >= range.min && value <= range.max

// score по умолчанию — итог с вайбом: именно его видно на карточке.
// Принимает и готовый диапазон, и его код ('hi'), чтобы вызывать было проще.
export function filterByScore(list, range) {
  const byCode = typeof range === 'string' ? range : range?.value
  // Объект может прийти из localStorage без min/max (сохранили только value) —
  // тогда берём границы из SCORE_RANGES по коду.
  const picked = SCORE_RANGES.find((item) => item.value === byCode) ||
    (range && typeof range === 'object' && Number.isFinite(range.min) ? range : null)
  if (!picked || picked.value === 'all') return list
  return list.filter((anime) => inRange(Number(anime.finalScore) || 0, picked))
}

export const BOOKMARK_FILTERS = [
  { value: 'rescore', label: 'Пересмотреть оценку' },
  { value: 'rewatch', label: 'Пересмотреть' },
  { value: 'essay', label: 'Написать эссе' },
]

export function filterByBookmark(list, bookmark) {
  if (!bookmark) return list
  return list.filter((anime) => {
    const current = anime.bookmark
    return Array.isArray(current) ? current.includes(bookmark) : current === bookmark
  })
}

// Значение из localStorage может быть пустым, битым или старого формата —
// на выходе всегда объект с тремя известными ключами.
export const DEFAULT_FILTERS = { genre: 'all', score: 'all', bookmark: null }

export function normalizeFilters(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_FILTERS }
  return {
    genre: typeof raw.genre === 'string' && raw.genre ? raw.genre : 'all',
    // score исторически мог быть сохранён объектом { value, min, max } — берём код.
    score: typeof raw.score === 'string' && raw.score
      ? raw.score
      : (raw.score && typeof raw.score === 'object' && typeof raw.score.value === 'string' ? raw.score.value : 'all'),
    bookmark: typeof raw.bookmark === 'string' && raw.bookmark ? raw.bookmark : null,
  }
}

export const hasActiveFilters = (filters = {}) =>
  Boolean((filters.genre && filters.genre !== 'all') ||
    (filters.score && (typeof filters.score === 'string' ? filters.score !== 'all' : filters.score.value !== 'all')) ||
    filters.bookmark)

// Всё вместе: жанр → балл → закладка → сортировка.
// Поиск остаётся в matchesQuery, чтобы не смешивать его с фильтрами.
export function applyFilters(list, filters = {}) {
  const safe = normalizeFilters(filters)
  let result = list
  result = filterByGenre(result, safe.genre)
  result = filterByScore(result, safe.score)
  result = filterByBookmark(result, safe.bookmark)
  return sortByField(result, filters?.sort)
}
