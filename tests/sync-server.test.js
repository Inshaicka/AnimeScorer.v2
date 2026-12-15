// Сервер синхронизации: полный путь «вход → отправка → версия → замена».
// Google заменён двойником на fetch, поэтому тест не ходит в сеть.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createSyncServer, pkcePair } from '../tools/sync-server.mjs'

function fakeGoogle() {
  const calls = []
  const files = new Map([['folder-1', { id: 'folder-1', name: 'AnimeScorerSync', mimeType: 'application/vnd.google-apps.folder', text: '' }]])
  let counter = 0
  const fetchImpl = async (url, init = {}) => {
    // Строка запроса приходит с экранированием (%3D, %27) — разворачиваем,
    // иначе проверки на подстроки в q не работают.
    const u = decodeURIComponent(String(url))
    calls.push({ url: u, method: init.method || 'GET' })
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status })
    if (u.includes('oauth2') || u.includes('/token')) return json({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 })
    if (u.includes('/files?q=') && u.includes('mimeType')) return json({ files: [{ id: 'folder-1', name: 'AnimeScorerSync' }] })
    if (u.includes('/files?q=') && u.includes("name='animescorer-sync.json'")) {
      const found = [...files.values()].find((f) => f.name === 'animescorer-sync.json')
      return json({ files: found ? [{ id: found.id, name: found.name, modifiedTime: '2026-01-01T00:00:00Z' }] : [] })
    }
    if (u.includes('/files?q=') && u.includes('name contains')) {
      const versions = [...files.values()].filter((f) => f.name.startsWith('animescorer-') && f.name.endsWith('.json'))
      return json({ files: versions.map((f) => ({ id: f.id, name: f.name, createdTime: '2026-01-01T00:00:00Z' })) })
    }
    if (u.includes('alt=media')) {
      const f = files.get(u.split('/files/')[1].split('?')[0])
      return f ? json(JSON.parse(f.text || '{}')) : json({}, 404)
    }
    if (init.method === 'POST' || init.method === 'PATCH') {
      const meta = (init.body?.match(/"name":\s*"([^"]+)"/) || [])[1] || 'file'
      const id = init.method === 'PATCH' ? u.split('/files/')[1].split('?')[0] : `f${++counter}`
      // Содержимое — последняя часть multipart: после второго заголовочного блока
      // и до закрывающей границы.
      const parts = init.body?.split('\r\n\r\n') || []
      const raw = parts.length > 2 ? parts[2].replace(/\r?\n--[\s\S]*$/, '') : '{}'
      files.set(id, { id, name: meta, text: raw })
      return json({ id })
    }
    return json({})
  }
  return { fetchImpl, calls, files }
}

function makeServer() {
  const root = mkdtempSync(path.join(tmpdir(), 'as-sync-'))
  const google = fakeGoogle()
  const engine = createSyncServer({ root, clientId: 'cid', clientSecret: 'sec', fetchImpl: google.fetchImpl, port: 5199 })
  return { engine, root, google }
}

test('PKCE: пара verifier/challenge детерминирована и различается между вызовами', () => {
  const a = pkcePair()
  const b = pkcePair()
  assert.ok(a.verifier.length >= 43)
  assert.ok(a.challenge.length >= 43)
  assert.notEqual(a.verifier, b.verifier)
  assert.notEqual(a.challenge, b.challenge)
  assert.ok(!a.challenge.includes('='), 'base64url без padding')
})

test('безвходовой статус: не настроен или не вошли — не падает', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'as-sync-'))
  const empty = createSyncServer({ root, clientId: '', clientSecret: '', fetchImpl: async () => new Response('{}'), port: 5199 })
  assert.equal(empty.status().configured, false)
  assert.equal(empty.status().signedIn, false)
  assert.ok(empty.login('http://localhost:5199').error)
})

test('вход: ссылка содержит PKCE и drive.file, callback кладёт refresh на диск', async () => {
  const { engine, root } = makeServer()
  const login = engine.login('http://localhost:5199')
  assert.ok(login.url.includes('code_challenge='), 'code_challenge в ссылке')
  assert.ok(login.url.includes('S256'), 'метод challenge S256')
  assert.ok(login.url.includes('drive.file'), 'узкий scope drive.file')
  assert.ok(login.url.includes('access_type=offline'), 'refresh token запрошен')

  const result = await engine.callback(new URLSearchParams({ code: 'CODE' }), 'http://localhost:5199')
  assert.equal(result.ok, true)
  const tokens = JSON.parse(readFileSync(path.join(root, '.sync-tokens.json'), 'utf8'))
  assert.equal(tokens.refresh_token, 'RT')
  assert.equal(engine.status().signedIn, true)
})

test('отправка: локальный файл пишется сразу, в Drive — по flush, версия создаётся', async () => {
  const { engine, root, google } = makeServer()
  engine.login('http://localhost:5199')
  await engine.callback(new URLSearchParams({ code: 'CODE' }), 'http://localhost:5199')

  engine.queue({ animes: [{ id: '1', title: 'A' }], updatedAt: 111, count: 1 })
  assert.ok(existsSync(path.join(root, 'backups', 'animescorer-sync.json')), 'локальная копия сразу')
  assert.equal(google.files.has('f1'), false, 'в Drive без flush ничего нет')

  const flushed = await engine.flushNow()
  assert.equal(flushed.ok, true)
  const names = [...google.files.values()].map((f) => f.name)
  assert.ok(names.includes('animescorer-sync.json'), 'текущий файл')
  assert.ok(names.some((n) => n.startsWith('animescorer-') && n.endsWith('.json')), 'версия')
  assert.equal(engine.status().pending, false)
})

test('пустой flush ничего не отправляет (перезапуск сервера не заливает старое)', async () => {
  const { engine, root } = makeServer()
  engine.login('http://localhost:5199')
  await engine.callback(new URLSearchParams({ code: 'CODE' }), 'http://localhost:5199')
  engine.queue({ animes: [{ id: '1', title: 'A' }], updatedAt: 111 })
  await engine.flushNow()

  // новый сервер на той же папке: файл есть, память пустая
  const restarted = createSyncServer({ root, clientId: 'cid', clientSecret: 'sec', fetchImpl: async () => new Response('{}'), port: 5199 })
  const result = await restarted.flushNow()
  assert.equal(result.skipped, 'nothing')
})

test('latest читает текущий файл, копия перед заменой сохраняется в backups/', async () => {
  const { engine } = makeServer()
  engine.login('http://localhost:5199')
  await engine.callback(new URLSearchParams({ code: 'CODE' }), 'http://localhost:5199')
  engine.queue({ animes: [{ id: '7', title: 'Семь' }], updatedAt: 222 })
  await engine.flushNow()

  const latest = await engine.latest('http://localhost:5199')
  assert.equal(latest.data.animes[0].title, 'Семь')

  const backup = engine.backup([{ id: '1', title: 'старая база' }])
  assert.equal(backup.ok, true)
  assert.ok(existsSync(backup.file))
})

test('без входа запросы к Drive отвечают no_auth, а не падают', async () => {
  const { engine } = makeServer()
  await assert.rejects(
    () => engine.latest('http://localhost:5199'),
    (error) => error.code === 'no_auth' || /no_auth|вход/i.test(error.message),
  )
  assert.equal(engine.backup([]).ok, false)
})

test('logout стирает токен с диска', async () => {
  const { engine, root } = makeServer()
  engine.login('http://localhost:5199')
  await engine.callback(new URLSearchParams({ code: 'CODE' }), 'http://localhost:5199')
  assert.ok(existsSync(path.join(root, '.sync-tokens.json')))
  engine.logout()
  assert.equal(existsSync(path.join(root, '.sync-tokens.json')), false)
  assert.equal(engine.status().signedIn, false)
})
