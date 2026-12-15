// Локальный сервер синхронизации с Google Drive.
//
// Зачем он нужен: refresh token нельзя держать в браузере (он попадёт в
// localStorage и в бэкап). Поэтому OAuth с PKCE проходит на сервере,
// токены лежат в файле вне git, а браузер общается с сервером по своему origin.
//
// Маршруты:
//   GET  /sync/status        — что известно: настроено ли, есть ли вход, когда синхронизировались
//   POST /sync/login         — вернёт ссылку на Google для входа
//   GET  /sync/callback      — Google возвращает сюда код; отсюда редирект в приложение
//   POST /sync/logout        — забыть токены
//   GET  /sync/latest        — последняя версия из Drive
//   POST /sync/push          — отправить базу в Drive (пишет и локальный файл на диск)
//   GET  /sync/local         — что лежит в локальном файле синхронизации
//   POST /sync/backup        — положить версию в backups/ перед заменой базы
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const SCOPES = ['https://www.googleapis.com/auth/drive.file']
// Адреса Google вынесены в константы окружения: тесты подменяют их на
// локальный двойник и проходят весь путь без реального аккаунта.
const DRIVE_API = process.env.ANIMESCORER_DRIVE_API || 'https://www.googleapis.com/drive/v3'
const DRIVE_UPLOAD = process.env.ANIMESCORER_DRIVE_UPLOAD || 'https://www.googleapis.com/upload/drive/v3'
const FOLDER_NAME = 'AnimeScorerSync'
const SYNC_FILE = 'animescorer-sync.json'
const VERSIONS_TO_KEEP = 20
const PUSH_DELAY = 10_000
const TOKEN_URL = process.env.ANIMESCORER_TOKEN_URL || 'https://oauth2.googleapis.com/token'
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth'

const safeJson = (value, fallback = null) => {
  try { return JSON.parse(value) } catch { return fallback }
}

function readJsonFile(file, fallback = null) {
  if (!existsSync(file)) return fallback
  try { return safeJson(readFileSync(file, 'utf8'), fallback) } catch { return fallback }
}

function writeJsonFile(file, data) {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 })
}

// Хранилище токенов: файл в корне проекта, исключён из git через .gitignore.
export function createTokenStore(file) {
  return {
    file,
    read() { return readJsonFile(file, null) },
    write(data) { writeJsonFile(file, data) },
    clear() { try { if (existsSync(file)) unlinkSync(file) } catch {} },
  }
}

const base64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const pkcePair = () => {
  const verifier = base64url(randomBytes(48))
  const challenge = base64url(createHash('sha256').update(verifier).digest())
  return { verifier, challenge }
}

export function createSyncServer({
  root,
  clientId = '',
  clientSecret = '',
  port = 5199,
  fetchImpl = (...args) => fetch(...args),
  now = () => Date.now(),
  log = (...args) => console.log(...args),
} = {}) {
  const tokens = createTokenStore(path.join(root, '.sync-tokens.json'))
  const localFile = path.join(root, 'backups', SYNC_FILE)
  const backupsDir = path.join(root, 'backups')
  // pending стартует как null: файл на диске — это уже отправленное (или
  // отправляемое) состояние. Иначе перезапуск сервера заново залил бы в облако
  // старую копию, даже если пользователь ничего не менял.
  const state = { flow: null, lastPush: 0, timer: null, pending: null }

  const redirectUri = (base) => `${base}/sync/callback`

  async function refreshAccessToken(origin) {
    const stored = tokens.read()
    if (!stored?.refresh_token) return null
    const body = new URLSearchParams({
      client_id: clientId,
      refresh_token: stored.refresh_token,
      grant_type: 'refresh_token',
    })
    if (clientSecret) body.set('client_secret', clientSecret)
    const response = await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })
    if (!response.ok) {
      log('[sync] refresh failed', response.status)
      return null
    }
    const data = await response.json()
    const next = {
      ...stored,
      access_token: data.access_token,
      access_expires_at: now() + (Number(data.expires_in) || 3500) * 1000,
    }
    tokens.write(next)
    return next
  }

  async function accessToken(origin) {
    const stored = tokens.read()
    if (!stored?.refresh_token) return null
    if (stored.access_token && Number(stored.access_expires_at) > now() + 60_000) return stored.access_token
    const refreshed = await refreshAccessToken(origin)
    return refreshed?.access_token || null
  }

  async function driveFetch(url, options = {}, origin) {
    const token = await accessToken(origin)
    if (!token) throw Object.assign(new Error('Нужен вход в Google.'), { code: 'no_auth' })
    const response = await fetchImpl(url, {
      ...options,
      headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` },
    })
    if (response.status === 401) {
      tokens.clear()
      throw Object.assign(new Error('Вход в Google истёк, нужен новый.'), { code: 'no_auth' })
    }
    if (!response.ok) {
      const payload = await response.json().catch(() => null)
      throw new Error(payload?.error?.message || `Drive ответил HTTP ${response.status}`)
    }
    return response
  }

  async function ensureFolder(origin) {
    const q = `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
    const list = await driveFetch(`${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id)&spaces=drive`, {}, origin)
    const data = await list.json()
    if (data.files?.length) return data.files[0].id
    const created = await driveFetch(`${DRIVE_API}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
    }, origin)
    return (await created.json()).id
  }

  async function listVersions(origin, folderId) {
    const q = `'${folderId}' in parents and trashed=false and name contains 'animescorer-'`
    const response = await driveFetch(
      `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name,createdTime,size)&orderBy=createdTime desc&pageSize=50`,
      {}, origin,
    )
    return (await response.json()).files || []
  }

  async function readFile(fileId, origin) {
    const response = await driveFetch(`${DRIVE_API}/files/${fileId}?alt=media`, {}, origin)
    return response.text()
  }

  async function findCurrent(origin, folderId) {
    const q = `'${folderId}' in parents and trashed=false and name='${SYNC_FILE}'`
    const response = await driveFetch(`${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`, {}, origin)
    const data = await response.json()
    return data.files?.[0] || null
  }

  // Версия — это копия каждого пуш. Держим последние 20, остальные удаляем.
  async function rotateVersions(origin, folderId, payloadText) {
    const stamp = new Date(now()).toISOString().replace(/[:.]/g, '-')
    const boundary = `animescorer_${now()}`
    const metadata = { name: `animescorer-${stamp}.json`, mimeType: 'application/json', parents: [folderId] }
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`
      + `--${boundary}\r\nContent-Type: application/json\r\n\r\n${payloadText}\r\n--${boundary}--`
    await driveFetch(`${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }, origin)
    const files = await listVersions(origin, folderId)
    const extra = files.slice(VERSIONS_TO_KEEP)
    for (const file of extra) {
      await driveFetch(`${DRIVE_API}/files/${file.id}`, { method: 'DELETE' }, origin).catch(() => null)
    }
  }

  async function pushNow(origin) {
    const payload = state.pending
    if (!payload) return { ok: true, skipped: 'nothing' }
    const folderId = await ensureFolder(origin)
    const text = JSON.stringify(payload)
    const boundary = `animescorer_${now()}`
    const current = await findCurrent(origin, folderId)
    const metadata = current
      ? { name: SYNC_FILE, mimeType: 'application/json' }
      : { name: SYNC_FILE, mimeType: 'application/json', parents: [folderId] }
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`
      + `--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`
    const url = current
      ? `${DRIVE_UPLOAD}/files/${current.id}?uploadType=multipart&fields=id,modifiedTime`
      : `${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id,modifiedTime`
    await driveFetch(url, {
      method: current ? 'PATCH' : 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }, origin)
    await rotateVersions(origin, folderId, text)
    state.lastPush = now()
    state.pending = null
    writeJsonFile(path.join(root, 'backups', 'sync-state.json'), { lastPush: state.lastPush })
    return { ok: true, at: state.lastPush }
  }

  const engine = {
    status() {
      const stored = tokens.read()
      return {
        configured: Boolean(clientId),
        signedIn: Boolean(stored?.refresh_token),
        email: stored?.email || '',
        lastPush: state.lastPush || readJsonFile(path.join(root, 'backups', 'sync-state.json'), {})?.lastPush || 0,
        pending: Boolean(state.pending),
        file: existsSync(localFile) ? localFile : null,
      }
    },

    login(reqOrigin) {
      if (!clientId) return { error: 'Не задан GOOGLE_CLIENT_ID (см. .env.example).' }
      const { verifier, challenge } = pkcePair()
      state.flow = { verifier, at: now(), origin: reqOrigin }
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri(reqOrigin),
        response_type: 'code',
        scope: SCOPES.join(' '),
        access_type: 'offline',
        prompt: 'consent',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: base64url(randomBytes(12)),
      })
      return { url: `${AUTH_URL}?${params}` }
    },

    async callback(query, reqOrigin) {
      const code = query.get('code')
      if (!code) return { error: query.get('error') || 'Google не вернул код.' }
      const flow = state.flow
      if (!flow) return { error: 'Поток входа не найден, начните заново.' }
      const body = new URLSearchParams({
        client_id: clientId,
        code,
        code_verifier: flow.verifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri(reqOrigin),
      })
      if (clientSecret) body.set('client_secret', clientSecret)
      const response = await fetchImpl(TOKEN_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.refresh_token) {
        return { error: data.error_description || data.error || 'Не удалось получить refresh token.' }
      }
      tokens.write({
        refresh_token: data.refresh_token,
        access_token: data.access_token,
        access_expires_at: now() + (Number(data.expires_in) || 3500) * 1000,
        savedAt: now(),
      })
      state.flow = null
      return { ok: true }
    },

    logout() {
      tokens.clear()
      return { ok: true }
    },

    async latest(origin) {
      const folderId = await ensureFolder(origin)
      const current = await findCurrent(origin, folderId)
      if (!current) return { ok: true, data: null }
      const text = await readFile(current.id, origin)
      return { ok: true, data: safeJson(text, null), fileId: current.id, modifiedTime: current.modifiedTime }
    },

    // Браузер присылает базу → пишем на диск сразу, в Drive — через 10 секунд.
    queue(payload) {
      state.pending = payload
      writeJsonFile(localFile, payload)
      if (state.timer) clearTimeout(state.timer)
      state.timer = setTimeout(() => {
        state.timer = null
        engine.flush(state.origin || `http://localhost:${port}`).catch((error) => log('[sync] push failed:', error.message))
      }, PUSH_DELAY)
      state.origin = state.origin || `http://localhost:${port}`
      return { ok: true, queued: true, at: now() }
    },

    async flush(origin) {
      try { return await pushNow(origin) } catch (error) {
        if (error.code === 'no_auth') return { ok: false, reason: 'no_auth' }
        log('[sync] flush error:', error.message)
        return { ok: false, reason: error.message }
      }
    },

    local() {
      return { ok: true, data: readJsonFile(localFile, null) }
    },

    // Перед заменой локальной базы всегда оставляем её копию на диске.
    backup(list) {
      if (!Array.isArray(list) || !list.length) return { ok: false, reason: 'empty' }
      mkdirSync(backupsDir, { recursive: true })
      const stamp = new Date(now()).toISOString().slice(0, 19).replace(/[:T]/g, '-')
      const file = path.join(backupsDir, `before-sync-${stamp}.json`)
      writeFileSync(file, JSON.stringify(list, null, 2))
      const old = readdirSync(backupsDir).filter((name) => name.startsWith('before-sync-')).sort()
      for (const name of old.slice(0, Math.max(0, old.length - 10))) {
        try { unlinkSync(path.join(backupsDir, name)) } catch {}
      }
      return { ok: true, file }
    },

    // Для тестов: не ждать таймер.
    async flushNow() {
      if (state.timer) { clearTimeout(state.timer); state.timer = null }
      return engine.flush(state.origin || `http://localhost:${port}`)
    },
  }

  return engine
}

// Vite-плагин: поднимает маршруты /sync/* на том же сервере, что и приложение.
export function syncPlugin() {
  let engine = null
  return {
    name: 'animescorer-sync',
    configureServer(server) {
      const { root } = server.config
      engine = createSyncServer({
        root,
        clientId: process.env.GOOGLE_CLIENT_ID || '',
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
        port: server.config.server?.port || 5199,
      })
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/sync/')) return next()
        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
        const route = url.pathname.replace('/sync/', '')
        const origin = `${url.protocol}//${url.host}`
        const send = (code, data) => {
          res.statusCode = code
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          res.end(JSON.stringify(data))
        }
        const readBody = async () => {
          const chunks = []
          for await (const chunk of req) chunks.push(chunk)
          if (!chunks.length) return null
          try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { return null }
        }
        try {
          if (route === 'status' && req.method === 'GET') return send(200, engine.status())
          if (route === 'login' && req.method === 'POST') {
            const result = engine.login(origin)
            return send(result.error ? 400 : 200, result)
          }
          if (route === 'callback' && req.method === 'GET') {
            const result = await engine.callback(url.searchParams, origin)
            res.statusCode = 302
            res.setHeader('Location', `${origin}/#/list?sync=${result.ok ? 'ok' : 'error'}`)
            res.end()
            return
          }
          if (route === 'logout' && req.method === 'POST') return send(200, engine.logout())
          if (route === 'latest' && req.method === 'GET') {
            try { return send(200, await engine.latest(origin)) } catch (error) {
              return send(error.code === 'no_auth' ? 401 : 500, { ok: false, error: error.message, code: error.code })
            }
          }
          if (route === 'push' && req.method === 'POST') {
            const body = await readBody()
            if (!body?.animes) return send(400, { ok: false, error: 'Пустой payload.' })
            // Диагностика: в консоль сервера видно, кто и что отправил.
            console.log(`[sync] push: ${body.count ?? body.animes.length} записей, device ${body.deviceId || '?'}`)
            return send(200, engine.queue(body))
          }
          if (route === 'local' && req.method === 'GET') return send(200, engine.local())
          if (route === 'flush' && req.method === 'POST') return send(200, await engine.flushNow())
          if (route === 'backup' && req.method === 'POST') {
            const body = await readBody()
            return send(200, engine.backup(body?.animes))
          }
          return send(404, { ok: false, error: 'Маршрут не найден.' })
        } catch (error) {
          log('[sync] route error:', error.message)
          return send(500, { ok: false, error: error.message })
        }
      })
    },
  }
}
