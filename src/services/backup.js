import { normalizeAnime, normalizeSeason } from '../domain/anime.js'
import { computeScores } from '../domain/scoring.js'
import { dateStamp } from '../lib/utils.js'

const REQUIRED_NUMERIC = ['story', 'chars', 'anim', 'idea', 'vibe']

export function extractRecords(raw) {
  if (Array.isArray(raw)) return raw
  if (raw && Array.isArray(raw.animes)) return raw.animes
  return null
}

export function validateBackup(raw) {
  const records = extractRecords(raw)
  if (!records) {
    return { valid: [], invalid: 0, error: 'Ожидался массив аниме или объект с полем animes.' }
  }
  const valid = []
  const seen = new Set()
  let invalid = 0
  for (const record of records) {
    if (!record || typeof record !== 'object' || !record.id || typeof record.title !== 'string' || !record.title.trim()) {
      invalid += 1
      continue
    }
    const hasScores = REQUIRED_NUMERIC.every((key) => Number.isFinite(Number(record[key])))
    if (!hasScores) {
      invalid += 1
      continue
    }
    const id = String(record.id)
    if (seen.has(id)) continue
    seen.add(id)
    const anime = normalizeAnime(record)
    const computed = computeScores(anime)
    // Сохранённые значения не трогаем, если они были в файле.
    if (!Number.isFinite(Number(record.avgScore))) anime.avgScore = computed.avgScore
    if (!Number.isFinite(Number(record.finalScore))) anime.finalScore = computed.finalScore
    valid.push(anime)
  }
  return { valid, invalid, error: valid.length ? null : 'Не найдено ни одного корректного аниме.' }
}

export function serializeAnimes(list) {
  return JSON.stringify(list, null, 2)
}

export function exportFilename(date = new Date()) {
  return `anime-scorer_${dateStamp(date)}.json`
}

// Облачная копия: личный текст и встроенные постеры остаются только локально.
// Поля не удаляем, а обнуляем (кроме названия) — формат остаётся тем же,
// импорт понимает такой файл без ошибок.
const PRIVATE_TEXT = ['notes', 'synopsis', 'genres']

export function stripNotes(list) {
  return list.map((anime) => {
    const next = { ...anime }
    for (const field of PRIVATE_TEXT) if (next[field]) next[field] = ''
    return next
  })
}

export function buildCloudExport(list, { includePosters = false } = {}) {
  return stripNotes(includePosters ? list : stripPosters(list))
}

export function countNotes(list) {
  return list.filter((anime) => String(anime.notes || '').replace(/<[^>]+>/g, '').trim()).length
}

export function stripPosters(list) {
  return list.map((anime) => {
    const copy = {
      ...anime,
      seasons: (anime.seasons || []).map((season) => {
        const next = { ...season }
        if (typeof next.poster === 'string' && next.poster.startsWith('data:')) next.poster = ''
        return normalizeSeason(next)
      }),
    }
    if (typeof copy.poster === 'string' && copy.poster.startsWith('data:')) copy.poster = ''
    return copy
  })
}
