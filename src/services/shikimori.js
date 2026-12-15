import { FILE_PROXY_PLACEHOLDER, IS_FILE_PROTOCOL, SHIKI_PROXY_URL } from '../config.js'
import { SHIKI_CACHE_TTL } from '../config.js'

const MEMORY_LIMIT = 40
const memory = new Map()
const SEARCH_PREFIX = 'shiki_cache_search_'
const RELATED_PREFIX = 'shiki_cache_related_'

export class ShikimoriError extends Error {
  constructor(message, { status = 0, code = 'unknown', detail = '' } = {}) {
    super(message)
    this.name = 'ShikimoriError'
    this.status = status
    this.code = code
    this.detail = detail
  }
}

export const SYNOPSIS_LIMIT = 2000

export const RELATION_LABELS = {
  sequel: 'Продолжение',
  prequel: 'Предыстория',
  parent_story: 'Основная история',
  side_story: 'Побочная история',
  full_story: 'Полная история',
  alternative: 'Альтернативная версия',
  spin_off: 'Спин-офф',
  summary: 'Краткое содержание',
  adaptation: 'Адаптация',
  character: 'Персонаж',
  other: 'Другое',
  branch: 'Сезон франшизы',
}

export const relationLabel = (kind) => RELATION_LABELS[kind] || kind || 'Другое'

function readCache(prefix, key) {
  const memoryKey = `${prefix}${key}`
  const hit = memory.get(memoryKey)
  if (hit && Date.now() - hit.ts <= SHIKI_CACHE_TTL) return hit.data
  try {
    const raw = localStorage.getItem(memoryKey)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || Date.now() - Number(parsed.ts) > SHIKI_CACHE_TTL) {
      localStorage.removeItem(memoryKey)
      return null
    }
    memory.set(memoryKey, { ts: Date.now(), data: parsed.data })
    return parsed.data
  } catch {
    return null
  }
}

function writeCache(prefix, key, data) {
  const memoryKey = `${prefix}${key}`
  memory.set(memoryKey, { ts: Date.now(), data })
  if (memory.size > MEMORY_LIMIT) memory.delete(memory.keys().next().value)
  try {
    localStorage.setItem(memoryKey, JSON.stringify({ ts: Date.now(), data }))
  } catch {
    // Переполнение localStorage не должно ломать поиск.
  }
}

export function clearShikiCache() {
  memory.clear()
  try {
    Object.keys(localStorage)
      .filter((key) => key.startsWith(SEARCH_PREFIX) || key.startsWith(RELATED_PREFIX))
      .forEach((key) => localStorage.removeItem(key))
  } catch {}
}

export function cleanDescription(text = '') {
  return String(text)
    .replace(/\[([^\]]+)\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SYNOPSIS_LIMIT)
}

export function normalizeSearchItem(item) {
  const poster = item?.poster?.main2xUrl || item?.poster?.mainUrl || ''
  return {
    id: String(item?.id ?? ''),
    title: item?.russian || item?.name || 'Без названия',
    originalTitle: item?.name || '',
    poster,
    thumb: item?.poster?.mainUrl || poster,
    genres: Array.isArray(item?.genres)
      ? item.genres.map((genre) => genre?.russian).filter(Boolean).join(', ')
      : '',
    description: cleanDescription(item?.description || ''),
    episodes: Number(item?.episodes) || 0,
    episodesAired: Number(item?.episodesAired) || 0,
    duration: Number(item?.duration) || 0,
    kind: item?.kind || '',
    year: Number(item?.airedOn?.year) || 0,
    date: item?.airedOn?.date || '',
  }
}

function friendlyMessage(payload, status) {
  const detail = payload?.detail ? ` (${payload.detail})` : ''
  switch (payload?.code) {
    case 'network':
      return {
        message: 'Прокси не смог достучаться до Shikimori.',
        hint: 'Если приложение запущено локально, запрос идёт с вашего IP и может блокироваться провайдером. Разверните Worker на Cloudflare и укажите его адрес в «Подключении».',
      }
    case 'timeout':
      return { message: 'Shikimori не ответил за 15 секунд.', hint: 'Попробуйте позже или проверьте подключение.' }
    case 'rate_limit':
      return { message: payload.error || 'Shikimori ограничил частоту запросов.', hint: 'Подождите 10–20 секунд и повторите.' }
    case 'origin':
      return { message: 'Worker отклонил этот домен.', hint: 'Добавьте адрес приложения в ALLOWED_ORIGINS Worker\'а (или «*» для личного использования).' }
    case 'upstream_status':
    case 'upstream_body':
      return { message: payload.error || `Shikimori ответил HTTP ${status}.`, hint: 'Shikimori может быть временно недоступен. Повторите позже.' }
    default:
      return {
        message: payload?.error || `Прокси ответил HTTP ${status}.`,
        hint: detail ? `Детали: ${detail}` : 'Проверьте адрес прокси и что Worker развёрнут.',
      }
  }
}

export function shikiDisabled() {
  return IS_FILE_PROTOCOL && SHIKI_PROXY_URL === FILE_PROXY_PLACEHOLDER
}

export class ShikimoriDisabledError extends ShikimoriError {
  constructor() {
    super('Локальная версия открыта как файл: прокси Shikimori не настроен.', { code: 'proxy_unreachable' })
    this.name = 'ShikimoriDisabledError'
    this.detail = 'Откройте «Подключение» и укажите адрес развёрнутого Worker\'а. Пока его нет, поиск на Shikimori недоступен, всё остальное работает.'
  }
}

async function proxyJson(path, body, signal) {
  if (shikiDisabled()) throw new ShikimoriDisabledError()
  let response
  try {
    response = await fetch(`${SHIKI_PROXY_URL}${path}`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch (cause) {
    if (cause?.name === 'AbortError') throw cause
    throw new ShikimoriError(
      'Прокси Shikimori недоступен: возможно, приложение открыто по другому адресу или Worker не развёрнут.',
      { code: 'proxy_unreachable', detail: String(cause?.message || cause) },
    )
  }
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const { message, hint } = friendlyMessage(payload, response.status)
    throw new ShikimoriError(message, {
      status: response.status,
      code: payload?.code || 'proxy_error',
      detail: payload?.detail || hint,
    })
  }
  return payload
}

export async function searchShikimori(query, { signal, fresh = false } = {}) {
  const term = query.trim()
  if (!term) return []
  const key = term.toLowerCase()
  const cached = fresh ? null : readCache(SEARCH_PREFIX, key)
  if (cached) return cached
  const payload = await proxyJson('/graphql', { variables: { search: term } }, signal)
  if (!Array.isArray(payload?.data?.animes)) {
    throw new ShikimoriError('Некорректный ответ прокси Shikimori.', { code: 'upstream_body' })
  }
  const data = payload.data.animes.map(normalizeSearchItem)
  writeCache(SEARCH_PREFIX, key, data)
  return data
}

// Тайтл + связанные сезоны (sequel/side_story/alternative…). Манга-адаптации
// приходят с anime: null и просто отфильтровываются.
export async function fetchRelatedSeasons(id, { signal, fresh = false } = {}) {
  const key = String(id).trim()
  if (!/^\d+$/.test(key)) throw new ShikimoriError('Нужен числовой id Shikimori.', { code: 'input' })
  const cached = fresh ? null : readCache(RELATED_PREFIX, key)
  if (cached) return cached
  const payload = await proxyJson('/related', { id: key }, signal)
  const anime = payload?.data?.anime
  if (!anime) throw new ShikimoriError('Тайтл не найден на Shikimori.', { status: 404, code: 'not_found' })
  const base = { ...normalizeSearchItem(anime), relationKind: 'base', relation: 'Основной тайтл' }
  const seen = new Set([base.id])
  const related = []
  for (const item of Array.isArray(anime.related) ? anime.related : []) {
    if (!item?.anime) continue
    const normalized = normalizeSearchItem(item.anime)
    if (!normalized.id || seen.has(normalized.id)) continue
    seen.add(normalized.id)
    related.push({ ...normalized, relationKind: item.relationKind, relation: relationLabel(item.relationKind) })
  }
  related.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.title.localeCompare(b.title, 'ru'))
  const data = { base, related }
  writeCache(RELATED_PREFIX, key, data)
  return data
}

const ANIME_KINDS = new Set(['tv', 'movie', 'ova', 'ona', 'special'])

// Связи, по которым имеет смысл идти дальше. «character» и «other» тянут
// чужие франшизы (кроссоверы, пародии), поэтому их не раскрываем.
const EXPAND_RELATIONS = new Set(['sequel', 'prequel', 'parent_story', 'side_story', 'full_story'])

// Пауза между некэшированными запросами: DDoS-Guard у Shikimori отвечает 429
// на залпы, а заодно это бережёт суточный кеш браузера.
const FRANCHISE_PAUSE = 250
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function fetchRelatedSeasonsRetry(id, { signal, attempts = 3 } = {}) {
  let lastError
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fetchRelatedSeasons(id, { signal })
    } catch (error) {
      lastError = error
      if (error?.code !== 'rate_limit') throw error
      await sleep(700 * (attempt + 1))
    }
  }
  throw lastError
}

// У Shikimori связи не транзитивны: у Oreimo 1 в related лежат спецвыпуски,
// а второй сезон находится только из другого узла. Поэтому франшизу собираем
// обходом в ширину с бюджетом запросов; каждый узел кешируется на 24 часа.
//
// Важно различать «уже найдено» (seen) и «уже запрошено» (expanded).
// Раньше это был один Set, и тайтл, положенный в очередь, при извлечении
// пропускался условием seen.has(id) — связи не раскрывались вовсе.
export async function collectFranchise(rootId, { signal, onProgress, budget = 30, seedIds = [] } = {}) {
  const found = new Map()
  const expanded = new Set()
  const queue = [String(rootId), ...seedIds.map(String)]
  let fetches = 0
  let truncated = false
  let failed = false

  // В список попадают только тайтлы, пришедшие по «сезонным» связям.
  // character/other — это персонажи и кроссоверы, их не берём вовсе.
  const add = (item, isRoot) => {
    if (!item?.id) return false
    if (!ANIME_KINDS.has(item.kind)) return false
    if (!isRoot && !EXPAND_RELATIONS.has(item.relationKind)) return false
    if (found.has(item.id)) return false
    found.set(item.id, { ...item, isRoot })
    return true
  }

  const enqueue = (item) => {
    if (!EXPAND_RELATIONS.has(item.relationKind)) return
    if (!ANIME_KINDS.has(item.kind)) return
    if (expanded.has(item.id)) return
    if (queue.includes(item.id)) return
    queue.push(item.id)
  }

  while (queue.length) {
    if (fetches >= budget) {
      truncated = true
      break
    }
    const id = String(queue.shift())
    if (expanded.has(id)) continue
    expanded.add(id)
    onProgress?.({ fetches, queued: queue.length + 1, found: found.size })
    try {
      // Пауза только между реальными сетевыми запросами — кеш избавит от лишних.
      if (fetches > 0 && !readCache(RELATED_PREFIX, id)) await sleep(FRANCHISE_PAUSE)
      const data = await fetchRelatedSeasonsRetry(id, { signal })
      fetches += 1
      const isRoot = id === String(rootId)
      const baseEntry = { ...data.base, isRoot, relationKind: isRoot ? 'base' : 'branch' }
      if (!add(baseEntry, isRoot)) {
        // Корень мог не пройти по kind (например, клип) — всё равно показываем.
        if (!found.has(data.base.id)) found.set(data.base.id, baseEntry)
      }
      for (const item of data.related) {
        if (!ANIME_KINDS.has(item.kind)) continue
        if (add(item, false)) enqueue(item)
      }
    } catch (cause) {
      if (cause?.name === 'AbortError') throw cause
      // Ошибка посреди обхода: показываем то, что нашли, и честно помечаем
      // список неполным — это лучше, чем стереть весь результат.
      failed = true
      if (fetches === 0) throw cause
      if (cause?.code === 'rate_limit' || cause?.code === 'timeout') break
    }
  }

  const entries = [...found.values()].sort((a, b) =>
    (a.date || '9999').localeCompare(b.date || '9999') ||
    Number(a.id) - Number(b.id))
  return { entries, truncated: truncated || failed, fetches }
}

// Связь фронтенда с Worker'ом: что ответил прокси и дотянулся ли он до Shikimori.
export async function checkShikimoriHealth({ signal } = {}) {
  try {
    const response = await fetch(`${SHIKI_PROXY_URL}/health`, { signal })
    const payload = await response.json().catch(() => null)
    if (!response.ok || !payload) {
      return {
        ok: false,
        code: 'proxy_error',
        message: `Прокси ответил HTTP ${response.status}.`,
        hint: 'Проверьте адрес прокси: он должен открывать /health.',
      }
    }
    return {
      ok: Boolean(payload.ok),
      code: payload.ok ? 'ok' : payload.upstream?.code || 'network',
      message: payload.ok ? 'Связь с Shikimori есть, можно искать.' : (payload.upstream?.message || 'Worker не достучался до Shikimori.'),
      hint: payload.hint || '',
      ms: payload.upstream?.ms,
      host: payload.upstream?.host || 'shikimori.io',
    }
  } catch (cause) {
    return {
      ok: false,
      code: 'proxy_unreachable',
      message: 'Прокси по этому адресу не отвечает.',
      hint: String(cause?.message || cause),
    }
  }
}

// Поля, которые нужно подставить в сезон из выбранного результата.
export function seasonPatchFromResult(result) {
  const episodes = result.episodes || result.episodesAired || 0
  return { episodes, episodeDuration: result.duration || 0 }
}
