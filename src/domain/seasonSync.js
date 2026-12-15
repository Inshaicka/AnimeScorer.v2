import { normalizeSeason } from './anime.js'
import { MAX_SEASONS } from '../config.js'

// Сопоставление «новый сезон Shikimori ↔ уже существующий сезон пользователя».
// Раньше связь была только по порядковому номеру, и добавление фильма в середину
// франшизы сдвигало пересмотры и серии на соседние сезоны.
//
// Два прохода:
//   1) по устойчивой идентичности — shikiId, затем постер;
//   2) оставшиеся сопоставляются по порядку (для старых записей без shikiId
//      и без постера). Если в выдаче что-то вставилось в середину, во втором
//      проходе участвуют только действительно «свободные» сезоны.
function normalizeList(existing = []) {
  return existing.map((raw, index) => normalizeSeason(raw, index))
}

// Из выдачи «все сезоны» собираем список до 20 сезонов по порядку выхода.
// Уже заполненные пользователем поля не затираются: новые данные лить
// можно только в пустые места, иначе человек потеряет свои правки.
export function buildSyncSeasons(entries, existing = []) {
  const ordered = entries.slice(0, MAX_SEASONS)
  const previous = normalizeList(existing)

  const byShikiId = new Map()
  const byPoster = new Map()
  for (const season of previous) {
    if (season.shikiId) byShikiId.set(String(season.shikiId), season)
    if (season.poster) byPoster.set(season.poster, season)
  }

  const claimed = new Set()
  const matches = new Array(ordered.length).fill(null)

  // Проход 1: только явные совпадения по id или постеру.
  ordered.forEach((entry, index) => {
    const id = entry?.id ? String(entry.id) : ''
    if (id && byShikiId.has(id)) {
      const hit = byShikiId.get(id)
      if (!claimed.has(hit)) { matches[index] = hit; claimed.add(hit) }
      return
    }
    if (entry?.poster && byPoster.has(entry.poster)) {
      const hit = byPoster.get(entry.poster)
      if (!claimed.has(hit)) { matches[index] = hit; claimed.add(hit) }
    }
  })

  // Проход 2: остатки сопоставляем по порядку среди ещё не занятых сезонов.
  const free = previous.filter((season) => !claimed.has(season))
  let cursor = 0
  ordered.forEach((entry, index) => {
    if (matches[index]) return
    if (cursor < free.length) { matches[index] = free[cursor]; cursor += 1 }
  })

  return ordered.map((entry, index) => {
    const current = matches[index] || normalizeSeason({}, index)
    const episodes = Number(entry.episodes) || Number(entry.episodesAired) || 0
    const duration = Number(entry.duration) || 0
    return {
      ...current,
      num: index + 1,
      shikiId: entry.id ? String(entry.id) : current.shikiId || '',
      episodes: current.episodes || episodes,
      episodeDuration: current.episodeDuration || duration,
      poster: current.poster || entry.poster || '',
    }
  })
}

// Дополнительная страховка: сезоны, которых нет в новой выдаче, не исчезают
// молча — они дописываются в конец со своими данными.
export function keepOrphanSeasons(seasons, existing = []) {
  const seen = new Set(seasons.map((season) => season.shikiId).filter(Boolean))
  const posters = new Set(seasons.map((season) => season.poster).filter(Boolean))
  const orphans = existing
    .map((raw, index) => normalizeSeason(raw, index))
    .filter((season) => {
      if (season.shikiId && seen.has(season.shikiId)) return false
      if (season.poster && posters.has(season.poster)) return false
      return Boolean(season.episodes || season.episodeDuration || season.rewatchCount)
    })
  return [...seasons, ...orphans.map((season, index) => ({ ...season, num: seasons.length + index + 1 }))]
}

export function syncSummary(seasons, existing = []) {
  let filledEpisodes = 0
  let filledDuration = 0
  let filledPoster = 0
  let keptValues = 0
  seasons.forEach((season, index) => {
    const before = existing[index] || {}
    if (season.episodes && !Number(before.episodes)) filledEpisodes += 1
    else if (season.episodes && Number(before.episodes)) keptValues += 1
    if (season.episodeDuration && !Number(before.episodeDuration)) filledDuration += 1
    if (season.poster && !before.poster) filledPoster += 1
  })
  return { filledEpisodes, filledDuration, filledPoster, keptValues }
}

// По умолчанию отмечаем сам тайтл и все телесериалы франшизы.
// Фильмы, OVA и спецвыпуски остаются в списке, но снятыми — решает пользователь.
export function defaultSelectedIds(entries = []) {
  const ids = new Set()
  for (const item of entries) {
    if (item.isRoot || item.kind === 'tv') ids.add(item.id)
  }
  return ids
}
