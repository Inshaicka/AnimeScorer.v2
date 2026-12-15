// Chrome открывает file:// как приватную сессию: IndexedDB в ней удаляется
// при закрытии вкладки. Поэтому для локального билда:
//   1) один раз просим постоянное хранилище (navigator.storage.persist);
//   2) храним резервную копию базы в localStorage и восстанавливаем её,
//      если IndexedDB пришла пустой;
//   3) отдельно копируем базу из «приватного» (file://) хранилища в постоянное
//      (localhost), чтобы коллекция не жила только до закрытия браузера.
import { DB_NAME, DB_VERSION, STORE, openDb, readFrom, writeTo } from './idb.js'

export const MIRROR_KEY = 'animescorer_snapshot_v1'
// Отдельная пометка: снимок появился из встроенного сида, а не из базы
// пользователя. Пока она стоит, база не уходит в облако.
export const SEED_FLAG = 'animescorer_seeded'
export const MIRROR_STAMP = 'animescorer_snapshot_ts'

import seedData from '../data/seed-backup.json'

// Встроенная копия для локального файла: если IndexedDB открыта «приватно»
// и обнулилась, приложение стартует не с пустого экрана, а с этой базы.
// Импорт статический, поэтому работает и в file://, где fetch файлов запрещён.
export function readEmbeddedSeed() {
  const data = seedData
  return Array.isArray(data?.animes) ? data.animes : Array.isArray(data) ? data : null
}

export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted?.()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export function readMirror() {
  try {
    const raw = localStorage.getItem(MIRROR_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed?.animes) || !parsed.animes.length) return null
    return { animes: parsed.animes, savedAt: Number(parsed.savedAt) || 0 }
  } catch {
    return null
  }
}

// Метка seed НЕ снимается автоматически при первой правке: восстановленная
// демо-база — это ещё не «свои данные», и заливать её в облако нельзя.
// Снимают её только явные действия: импорт своего JSON или «Отправить в облако».
export function markSeedFlag(on) {
  try {
    if (on) localStorage.setItem(SEED_FLAG, '1')
    else localStorage.removeItem(SEED_FLAG)
  } catch {}
}

export function isSeedFlagged() {
  try { return localStorage.getItem(SEED_FLAG) === '1' } catch { return false }
}

export function writeMirror(list) {
  if (!Array.isArray(list) || !list.length) return false
  const build = (source) => JSON.stringify({ savedAt: Date.now(), animes: source })
  try {
    localStorage.setItem(MIRROR_KEY, build(list))
    return true
  } catch {
    // Квота закончилась: снимок без base64-постеров и без описаний —
    // оценки, сезоны и заметки для страховки важнее картинок.
    try {
      const light = list.map((anime) => ({
        ...anime,
        poster: anime.poster?.startsWith('data:') ? '' : anime.poster,
        seasons: (anime.seasons || []).map((season) => ({
          ...season,
          poster: season.poster?.startsWith('data:') ? '' : season.poster,
        })),
      }))
      localStorage.setItem(MIRROR_KEY, build(light))
      return true
    } catch {
      return false
    }
  }
}

// Восстановление после того, как приватное хранилище обнулилось.
export async function restoreIfEmpty(dbList, { allowSeed = false } = {}) {
  if (dbList.length) return { list: dbList, source: 'db' }
  const mirror = readMirror()
  if (mirror) {
    // Снимок на диске важнее встроенного сида: сид — демо-данные, а снимок —
    // реальная база пользователя. Флаг seedSync запрещает отправку базы в облако,
    // пока пользователь не подтвердит, что это «его» данные.
    return { list: mirror.animes, source: 'localStorage', savedAt: mirror.savedAt, seedSync: isSeedFlagged() }
  }
  if (allowSeed) {
    const seed = readEmbeddedSeed()
    if (seed?.length) {
      markSeedFlag(true)
      return { list: seed, source: 'seed' }
    }
  }
  return { list: dbList, source: 'empty' }
}

// file:// → localhost перенести IndexedDB нельзя: у каждого origin своя база.
// Поэтому с файла отдаём JSON-экспорт, а постоянная версия принимает его импортом.
export function canMoveToServer() {
  return typeof location !== 'undefined' && location.protocol === 'file:'
}

export async function exportForServer() {
  const db = await openDb()
  const list = await readFrom(db)
  db.close()
  if (!list.length) return { list: [], error: 'В локальной базе пусто.' }
  return { list }
}

export async function ensureStore() {
  const db = await openDb()
  const list = await readFrom(db)
  return list
}
