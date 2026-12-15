// Клиент синхронизации. Секретов здесь нет и быть не может: вход в Google
// выполняет локальный сервер (tools/sync-server.mjs), браузер только
// спрашивает у него статус и передаёт данные.
//
// Главное правило: локальная база — источник правды для интерфейса.
// В облако уходит полная копия (заметки, описания, постеры), а при
// расхождении побеждает более поздний updatedAt записи.
import { buildSyncPayload, canPush, cloudIsNewer, latestUpdate, mergeCollections } from '../domain/sync.js'

const API = '/sync'
const DEVICE_KEY = 'animescorer_device_id'
const TOMBSTONES_KEY = 'animescorer_tombstones'
const LAST_SYNC_KEY = 'animescorer_last_sync'

export const isSyncAvailable = () =>
  typeof location !== 'undefined' && !['file:'].includes(location.protocol)

export function deviceId() {
  try {
    const saved = localStorage.getItem(DEVICE_KEY)
    if (saved) return saved
    const id = Math.random().toString(36).slice(2, 10)
    localStorage.setItem(DEVICE_KEY, id)
    return id
  } catch {
    return 'unknown'
  }
}

export function readTombstones() {
  try { return JSON.parse(localStorage.getItem(TOMBSTONES_KEY) || '{}') || {} } catch { return {} }
}

export function writeTombstones(marks) {
  try { localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(marks || {})) } catch {}
}

export function readLastSync() {
  const value = Number(localStorage.getItem(LAST_SYNC_KEY))
  return Number.isFinite(value) ? value : 0
}

export function writeLastSync(at = Date.now()) {
  try { localStorage.setItem(LAST_SYNC_KEY, String(at)) } catch {}
}

async function call(pathname, options = {}) {
  const response = await fetch(`${API}/${pathname}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(data?.error || `Сервер синхронизации ответил HTTP ${response.status}`)
    error.code = data?.code || (response.status === 401 ? 'no_auth' : 'server')
    throw error
  }
  return data
}

export const fetchStatus = () => call('status')
export const startLogin = () => call('login', { method: 'POST' })
export const logout = () => call('logout', { method: 'POST' })
export const fetchLatest = () => call('latest')
export const pushNow = (payload) => call('push', { method: 'POST', body: JSON.stringify(payload) })
export const fetchLocal = () => call('local')
export const backupOnServer = (animes) => call('backup', { method: 'POST', body: JSON.stringify({ animes }) })
export const flushNow = () => call('flush', { method: 'POST' })

// Что делать при старте и при возврате на вкладку.
// Возвращает новое состояние: { action: 'none'|'pull'|'push', list?, stats? }
export async function pullIfNewer(localList, { localUpdatedAt } = {}) {
  const cloud = await fetchLatest()
  if (!cloud?.data) return { action: 'none', reason: 'empty-cloud' }
  if (!cloudIsNewer(localList, cloud.data, localUpdatedAt ?? latestUpdate(localList))) {
    return { action: 'none', reason: 'local-fresh' }
  }
  // Перед заменой базы сохраняем её копию на диске сервера.
  if (localList.length) await backupOnServer(localList).catch(() => null)
  const merged = mergeCollections(localList, cloud.data.animes, readTombstones())
  writeLastSync()
  return { action: 'pull', list: merged.list, stats: merged.stats }
}

// Отправка с защитой от затирания облака пустотой или seed-базой.
export async function pushIfAllowed(animes, { seed = false, force = false, cloudCount = 0 } = {}) {
  const guard = canPush(animes, { seed, force, cloudCount })
  if (!guard.ok) return { ok: false, reason: guard.reason }
  const payload = buildSyncPayload(animes, {
    tombstones: readTombstones(),
    deviceId: deviceId(),
  })
  await pushNow(payload)
  writeLastSync()
  return { ok: true, at: payload.updatedAt }
}

// Человеческие подписи для индикатора в интерфейсе.
export function describeSyncStatus({ status, online = true, pending = false, at = 0 }) {
  if (!status?.configured) return { tone: 'muted', text: 'Синхронизация не настроена' }
  if (!status.signedIn) return { tone: 'warn', text: 'Нужен вход в Google' }
  if (!online) return { tone: 'warn', text: 'Нет сети — изменения ждут' }
  if (pending) return { tone: 'busy', text: 'Отправляется…' }
  if (at || status.lastPush) {
    const when = new Date(at || status.lastPush)
    const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(when)
    const date = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit' }).format(when)
    return { tone: 'ok', text: `Сохранено в облаке · ${date} ${time}` }
  }
  return { tone: 'ok', text: 'Синхронизация включена' }
}
