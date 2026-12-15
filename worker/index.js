// Cloudflare Worker (ES modules). Без npm-зависимостей.
// POST /graphql  { "variables": { "search": "..." } } — поиск, лимит 6
// POST /related  { "id": "8769" }                    — тайтл и все связанные сезоны
// GET  /img?url=...                                  — постеры Shikimori
// GET  /health                                       — проверка связи с Shikimori
export const SEARCH_QUERY = `query AnimeScorerSearch($search: String!) {
  animes(search: $search, limit: 6, order: popularity) {
    id russian name
    poster { mainUrl main2xUrl }
    genres { russian }
    description episodes episodesAired duration kind
  }
}`

export const RELATED_QUERY = `query AnimeScorerRelated($ids: String) {
  animes(ids: $ids) {
    id russian name kind episodes episodesAired duration
    airedOn { year date }
    poster { mainUrl main2xUrl }
    genres { russian }
    description
    related {
      relationKind
      relationText
      anime {
        id russian name kind episodes episodesAired duration
        airedOn { year date }
        poster { mainUrl main2xUrl }
      }
    }
  }
}`

// По умолчанию Worker идёт в shikimori.io. Если этот домен недоступен
// (блокировка у провайдера или DDoS-Guard), можно переопределить переменной
// окружения SHIKI_API_URL, не меняя код.
const DEFAULT_API = 'https://shikimori.io/api/graphql'
const AGENT = 'AnimeScorer/2.0 (personal anime tracker)'
const MAX_BODY = 4096
const MAX_IMAGE = 12 * 1024 * 1024
const IMAGE_TYPE = /^image\/(?:jpeg|webp|png|gif|avif)$/i
const POSTER_PATH = /^\/(?:uploads\/poster\/(?:animes|mangas|ranobe)|system\/(?:animes|mangas|ranobe))\/[a-z0-9_/-]+\.(?:jpe?g|webp|png|gif|avif)$/i
const ID_LIST = /^[0-9]{1,8}(?:,[0-9]{1,8}){0,19}$/

const apiUrl = (env) => {
  const candidate = String(env?.SHIKI_API_URL || DEFAULT_API).trim()
  try {
    const url = new URL(candidate)
    return ['https:', 'http:'].includes(url.protocol) ? url : new URL(DEFAULT_API)
  } catch {
    return new URL(DEFAULT_API)
  }
}

export function isShikiHost(host) {
  return /^(?:(?:desu|nya|kawai|dere|moe|cdn|www)\.)?shikimori\.(?:io|one|org|me)$/i.test(host)
}

function posterTarget(value, env) {
  if (!value || value.length > 2048) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !isShikiHost(url.hostname) || !POSTER_PATH.test(url.pathname)) return null
    // У старых постеров менялся домен, но путь остался прежним:
    // картинка берётся с того же узла, что настроен для API.
    return new URL(url.pathname + url.search, apiUrl(env))
  } catch { return null }
}

const error = (message, status = 400, extra = {}, headers = {}) =>
  Response.json({ error: message, ...extra }, { status, headers })

async function readWithin(stream, limit) {
  if (!stream) return new Uint8Array()
  const reader = stream.getReader()
  const parts = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > limit) {
      await reader.cancel()
      return null
    }
    parts.push(value)
  }
  const buf = new Uint8Array(length)
  let pos = 0
  for (const part of parts) { buf.set(part, pos); pos += part.length }
  return buf
}

async function readJson(request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return { error: error('Нужен Content-Type: application/json.', 415) }
  }
  const buf = await readWithin(request.body, MAX_BODY)
  if (!buf) return { error: error('Слишком большой запрос.', 413) }
  try {
    return { body: JSON.parse(new TextDecoder().decode(buf)) }
  } catch {
    return { error: error('Некорректный JSON.') }
  }
}

async function callShikimori(query, variables, signal, env) {
  const upstream = await fetch(apiUrl(env), {
    method: 'POST', signal, redirect: 'manual',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': AGENT },
    body: JSON.stringify({ query, variables }),
  })
  if (upstream.status === 429) {
    const err = new Error('Shikimori ограничил частоту запросов. Подождите пару секунд.')
    err.code = 'rate_limit'
    throw err
  }
  if (!upstream.ok) {
    const err = new Error(`Shikimori ответил HTTP ${upstream.status}.`)
    err.code = 'upstream_status'
    throw err
  }
  const json = await upstream.json().catch(() => null)
  if (!json) {
    const err = new Error('Shikimori вернул не JSON.')
    err.code = 'upstream_body'
    throw err
  }
  return json
}

async function search(request, signal, env) {
  if (request.method !== 'POST') return error('Нужен POST.', 405)
  const { body, error: bad } = await readJson(request)
  if (bad) return bad
  const term = body?.variables?.search ?? body?.search
  if (typeof term !== 'string' || !term.trim() || term.trim().length > 200) {
    return error('Введите название от 1 до 200 символов.', 400, { code: 'input' })
  }
  const json = await callShikimori(SEARCH_QUERY, { search: term.trim() }, signal, env)
  if (!Array.isArray(json?.data?.animes)) {
    return error('Shikimori не вернул результаты поиска.', 502, { code: 'upstream_body' })
  }
  return Response.json({ data: { animes: json.data.animes } }, { headers: { 'Cache-Control': 'no-store' } })
}

async function related(request, signal, env) {
  if (request.method !== 'POST') return error('Нужен POST.', 405)
  const { body, error: bad } = await readJson(request)
  if (bad) return bad
  const raw = String(body?.id ?? body?.variables?.ids ?? '').trim()
  if (!ID_LIST.test(raw)) return error('Ожидался числовой id тайтла.', 400, { code: 'input' })
  const json = await callShikimori(RELATED_QUERY, { ids: raw }, signal, env)
  const anime = json?.data?.animes?.[0]
  if (!anime) return error('Тайтл не найден на Shikimori.', 404, { code: 'not_found' })
  return Response.json({ data: { anime } }, { headers: { 'Cache-Control': 'no-store' } })
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Основной путь — сам Shikimori. Если он не отдал картинку (у пользователя
// Shikimori может быть недоступен напрямую), берём уменьшенную копию через
// публичный кэш images.weserv.nl: тот же постер, но с их CDN.
const MIRROR = 'https://images.weserv.nl/'
const mirrorUrl = (target, width) => {
  const bare = target.host + target.pathname
  return `${MIRROR}?url=${encodeURIComponent(bare)}&w=${width || 400}&output=webp&default=1output=webp`
}

async function tryFetch(candidate, signal) {
  try {
    const response = await fetch(candidate, {
      signal, redirect: 'manual',
      headers: { 'User-Agent': AGENT, Accept: 'image/avif,image/webp,image/*' },
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 86400, '400-599': 0 } },
    })
    return response
  } catch {
    return null
  }
}

async function fetchPoster(target, signal) {
  let response = await tryFetch(target, signal)
  // DDoS-Guard может отдать 429/503 при залповой загрузке обложек: пауза и повтор.
  if (response && !response.ok && response.status !== 404) {
    await sleep(250)
    response = await tryFetch(target, signal)
  }
  if (response?.ok) return response
  if (response?.status === 404) return response
  const mirrored = await tryFetch(new URL(mirrorUrl(target)), signal)
  return mirrored?.ok ? mirrored : (response || mirrored || new Response('', { status: 502 }))
}

async function image(request, url, signal, env) {
  if (request.method !== 'GET') return error('Нужен GET.', 405)
  const target = posterTarget(url.searchParams.get('url'), env)
  if (!target) return error('Разрешены только ссылки на постеры Shikimori.', 400, { code: 'input' })
  const upstream = await fetchPoster(target, signal)
  if (!upstream.ok) return error('Не удалось загрузить постер.', upstream.status === 404 ? 404 : 502, { code: 'image' })
  const mime = upstream.headers.get('content-type')?.split(';')[0].trim() || ''
  if (!IMAGE_TYPE.test(mime)) return error('Ожидалось изображение.', 415, { code: 'image' })
  const data = await readWithin(upstream.body, MAX_IMAGE)
  if (!data) return error('Файл слишком большой.', 413, { code: 'image' })
  return new Response(data, { headers: {
    'Content-Type': mime,
    'Cache-Control': 'public, max-age=86400, stale-while-revalidate=3600',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  } })
}

// Проверка «доживает» ли Worker до Shikimori: мини-запрос с замером времени.
async function health(env) {
  const started = Date.now()
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    const json = await callShikimori('query { animes(limit: 1) { id } }', {}, controller.signal, env)
    clearTimeout(timer)
    const ok = Array.isArray(json?.data?.animes)
    return Response.json({
      ok,
      upstream: { ok, ms: Date.now() - started, host: apiUrl(env).host },
      hint: ok ? 'Связь с Shikimori есть.' : 'Shikimori ответил пустым результатом.',
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (cause) {
    return Response.json({
      ok: false,
      upstream: { ok: false, ms: Date.now() - started, code: cause?.code || 'network', message: String(cause?.message || cause), host: apiUrl(env).host },
      hint: 'Worker не смог достучаться до Shikimori. Если приложение запущено локально — запрос идёт с вашего IP и может блокироваться провайдером: разверните Worker на Cloudflare (wrangler.full.toml) и укажите его адрес в поле «Адрес прокси».',
    }, { status: 200, headers: { 'Cache-Control': 'no-store' } })
  }
}

// Кто имеет право звать Worker:
//   • свой же адрес (фронтенд и API на одном домене workers.dev) — всегда;
//   • localhost / 127.0.0.1 — приложение, запущенное через AnimeScorer.bat;
//   • всё, что перечислено в ALLOWED_ORIGINS (по умолчанию «*» для личного Worker'а).
// Раньше localhost получал 403 ещё и без CORS-заголовков, поэтому браузер
// показывал «Failed to fetch» вместо понятного текста.
function originAllowed(origin, url, allowed) {
  if (!origin) return true
  if (origin === url.origin) return true
  if (allowed.includes('*') || allowed.includes(origin)) return true
  try {
    const { hostname } = new URL(origin)
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true
  } catch {}
  return false
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url)
    const path = url.pathname.replace(/^\/shiki(?=\/)/, '')
    if (env.ASSETS && !url.pathname.startsWith('/shiki/')) return env.ASSETS.fetch(request)
    const origin = request.headers.get('Origin')
    const allowed = (env.ALLOWED_ORIGINS || '*').split(',').map(s => s.trim()).filter(Boolean)
    const cors = {
      'Access-Control-Allow-Origin': origin || '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    }
    if (!originAllowed(origin, url, allowed)) {
      return error('Origin не разрешён. Добавьте его в ALLOWED_ORIGINS Worker\'а.', 403, { code: 'origin' }, cors)
    }
    // Префлайт отвечаем до всякой работы: иначе браузер не покажет ни ответа, ни ошибки.
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 15000)
    let response
    try {
      if (path === '/graphql') response = await search(request, controller.signal, env)
      else if (path === '/related') response = await related(request, controller.signal, env)
      else if (path === '/img') response = await image(request, url, controller.signal, env)
      else if (path === '/health') response = await health(env)
      else response = error('Маршрут не найден.', 404, { code: 'route' })
    } catch (cause) {
      if (cause?.code === 'rate_limit') response = error(cause.message, 429, { code: 'rate_limit' })
      else if (controller.signal.aborted) {
        response = error('Shikimori не ответил за 15 секунд.', 504, { code: 'timeout' })
      } else {
        response = error('Не удалось получить ответ Shikimori.', 502, {
          code: 'network',
          detail: String(cause?.cause?.code || cause?.message || cause),
        })
      }
    } finally { clearTimeout(timer) }
    const h = response.headers
    h.set('X-Content-Type-Options', 'nosniff')
    h.set('Vary', 'Origin')
    if (origin) h.set('Access-Control-Allow-Origin', origin)
    h.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    h.set('Access-Control-Allow-Headers', 'Content-Type')
    h.set('Access-Control-Max-Age', '86400')
    return response
  },
}
