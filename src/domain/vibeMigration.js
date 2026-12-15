import { computeScores } from './scoring.js'
import {
  VIBE_SCALE_VERSION, appVibe, migrateVibeValue, scaleOf,
} from '../data/vibe.js'

export const VIBE_MIGRATION_KEY = 'animescorer_vibe_scale_v2'
export const VIBE_V3_MIGRATION_KEY = 'animescorer_vibe_scale_v3'

// Одна запись: вайб приводится к текущей формуле и итог пересчитывается
// по общему правилу finalScore = min(avgScore × vibe, 10). Маркер vibeScale
// делает миграцию идемпотентной.
export function migrateAnimeVibe(anime) {
  if (!anime || typeof anime !== 'object') return { anime, changed: false }
  if (scaleOf(anime) === VIBE_SCALE_VERSION) return { anime, changed: false }
  const vibe = migrateVibeValue(anime)
  const scores = computeScores({ ...anime, vibe })
  return {
    anime: {
      ...anime,
      vibe,
      avgScore: Number.isFinite(Number(anime.avgScore)) ? anime.avgScore : scores.avgScore,
      finalScore: scores.finalScore,
      vibeScale: VIBE_SCALE_VERSION,
    },
    changed: true,
  }
}

// Черновик формы: значение без метки считается старой шкалой 1.0–2.0.
export function migrateDraftVibe(draft) {
  if (!draft || typeof draft !== 'object') return draft
  const version = Number(draft.vibeScale)
  if (version === VIBE_SCALE_VERSION) return draft
  const raw = draft.vibe
  const hasVibe = raw !== undefined && raw !== null && raw !== ''
  let vibe = 1.5
  if (hasVibe) {
    const value = Number(raw)
    // v2-черновик хранит уже сжатое значение: разворачиваем обратно, чтобы
    // формула применилась к исходной ступени и не сжала дважды.
    vibe = version === 2 ? migrateVibeValue({ vibe: value, vibeScale: 2 }) : appVibe(value)
  }
  return { ...draft, vibe, vibeScale: VIBE_SCALE_VERSION }
}

export function needsVibeMigration(list) {
  return list.some((anime) => scaleOf(anime) !== VIBE_SCALE_VERSION)
}

export function migrateCollection(list) {
  let changed = 0
  const migrated = list.map((item) => {
    const result = migrateAnimeVibe(item)
    if (result.changed) changed += 1
    return result.anime
  })
  return { list: migrated, changed }
}

export function readMigrationFlag() {
  try {
    return localStorage.getItem(VIBE_MIGRATION_KEY) === 'done' && localStorage.getItem(VIBE_V3_MIGRATION_KEY) === 'done'
  } catch {
    return false
  }
}

export function readMigrationMarker() {
  try {
    return [localStorage.getItem(VIBE_MIGRATION_KEY), localStorage.getItem(VIBE_V3_MIGRATION_KEY)].filter(Boolean).join('+')
  } catch {
    return null
  }
}

export function writeMigrationFlag() {
  try {
    localStorage.setItem(VIBE_MIGRATION_KEY, 'done')
    localStorage.setItem(VIBE_V3_MIGRATION_KEY, 'done')
  } catch {}
}
