// Логика слияния двух баз: локальной и облачной.
//
// Правила (из ТЗ):
//   • объединение по id, побеждает более поздний updatedAt;
//   • удаления хранятся метками, чтобы удалённое не воскресало;
//   • пустая локальная база не затирает облако;
//   • встроенный seed не уходит в облако поверх свежих данных.
//
// Модуль чистый: ни сети, ни IndexedDB — всё это снаружи, поэтому логику
// можно проверять тестами на обычных объектах.

export const SYNC_VERSION = 1

const stamp = (value) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

const normalizeList = (list) => (Array.isArray(list) ? list.filter((item) => item && item.id) : [])

// Метки удалений: { [id]: timestamp }. Живут дольше, чем сама запись.
export function normalizeTombstones(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [id, ts] of Object.entries(raw)) {
    const value = stamp(ts)
    if (id && value) out[String(id)] = value
  }
  return out
}

// Удалённая запись не должна вернуться ни из облака, ни из локальной копии:
// метка «старше» самой записи — значит, её удалили уже после правки.
export function isDeleted(id, tombstones, item) {
  const deletedAt = tombstones?.[String(id)]
  if (!deletedAt) return false
  const updatedAt = stamp(item?.updatedAt ?? item?.createdAt)
  return updatedAt <= deletedAt
}

export function mergeCollections(local, cloud, tombstones = {}) {
  const marks = normalizeTombstones(tombstones)
  const byId = new Map()
  const stats = { added: 0, updated: 0, kept: 0, removed: 0 }

  for (const item of normalizeList(local)) {
    byId.set(String(item.id), { ...item, _from: 'local' })
  }

  for (const remote of normalizeList(cloud)) {
    const id = String(remote.id)
    const current = byId.get(id)
    if (!current) {
      byId.set(id, { ...remote, _from: 'cloud', _isNew: true })
      stats.added += 1
      continue
    }
    if (stamp(remote.updatedAt) > stamp(current.updatedAt)) {
      byId.set(id, { ...remote, _from: 'cloud', _isNew: false })
      stats.updated += 1
    } else {
      byId.set(id, { ...current, _isNew: false })
      stats.kept += 1
    }
  }

  // Метки удалений применяем последними: они сильнее любой версии.
  const result = []
  for (const [id, item] of byId) {
    if (isDeleted(id, marks, item)) {
      stats.removed += 1
      continue
    }
    const { _from, _isNew, ...clean } = item
    result.push(clean)
  }

  result.sort((a, b) => stamp(b.createdAt) - stamp(a.createdAt))
  return { list: result, stats }
}

// Набор данных, который уходит в облако. Полная копия: заметки, описания,
// жанры, постеры — всё. buildCloudExport (DriveModal) для синхронизации
// не годится, он намеренно вырезает заметки.
export function buildSyncPayload(animes, { tombstones = {}, deviceId = '', updatedAt = Date.now() } = {}) {
  const list = normalizeList(animes)
  return {
    app: 'AnimeScorer',
    syncVersion: SYNC_VERSION,
    updatedAt,
    deviceId: String(deviceId || ''),
    count: list.length,
    // Метки удалений уходят вместе с данными: без них другое устройство
    // воскресит удалённое при первом же слиянии.
    tombstones: normalizeTombstones(tombstones),
    animes: list,
  }
}

// Можно ли это отправлять в облако. Пустая база не должна затирать облако,
// если пользователь не сделал это осознанно (явная очистка).
export function canPush(list, { force = false, cloudCount = 0, seed = false } = {}) {
  const count = normalizeList(list).length
  if (seed && cloudCount > 0) {
    return { ok: false, reason: 'seed-over-cloud' }
  }
  if (count === 0 && cloudCount > 0 && !force) {
    return { ok: false, reason: 'empty-local' }
  }
  return { ok: true }
}

// Дата последней правки в базе — по ней решаем, есть ли что отправлять.
export function latestUpdate(list) {
  let latest = 0
  for (const item of normalizeList(list)) {
    latest = Math.max(latest, stamp(item.updatedAt), stamp(item.createdAt))
  }
  return latest
}

// Сравнение «облако новее локального» без полного слияния:
// нужно при запуске и при возврате на вкладку.
export function cloudIsNewer(localList, cloud, localUpdatedAt = 0) {
  if (!cloud || !Array.isArray(cloud.animes)) return false
  const cloudUpdated = stamp(cloud.updatedAt)
  if (!cloudUpdated) return normalizeList(cloud.animes).length > normalizeList(localList).length
  return cloudUpdated > stamp(localUpdatedAt) + 1000
}

// Метка удаления для id и её слияние с существующими.
export function addTombstone(tombstones, id, at = Date.now()) {
  return { ...normalizeTombstones(tombstones), [String(id)]: stamp(at) || Date.now() }
}

// Чистка старых меток: они нужны только пока устройство не увидит удаление.
export function pruneTombstones(tombstones, { olderThan = 90 * 24 * 60 * 60 * 1000, now = Date.now() } = {}) {
  const out = {}
  for (const [id, ts] of Object.entries(normalizeTombstones(tombstones))) {
    if (now - ts <= olderThan) out[id] = ts
  }
  return out
}
