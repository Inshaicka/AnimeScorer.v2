import test from 'node:test'
import assert from 'node:assert/strict'

// Кеш ответов живёт в localStorage и пережил бы соседний тест: у каждого
// теста свой чистый localStorage, иначе «цепочка 1..8» протечёт в соседний.
function freshLocalStorage() {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    key: (i) => [...store.keys()][i] ?? null,
    get length() { return store.size },
  }
}

// collectFranchise ходит через proxyJson → fetch('/shiki/related').
// Подменяем глобальный fetch цепочкой связей и считаем реальные запросы.
function mockChain(links, { kinds = {}, failOn = null, rateLimitOnce = new Set() } = {}) {
  freshLocalStorage()
  const requests = []
  const attempted = new Set()
  globalThis.fetch = async (url, init = {}) => {
    const body = JSON.parse(init.body || '{}')
    const id = String(body.id)
    requests.push(id)
    if (failOn === id) {
      return new Response(JSON.stringify({ error: 'boom', code: 'network' }), { status: 502 })
    }
    if (rateLimitOnce.has(id) && !attempted.has(id)) {
      attempted.add(id)
      return new Response(JSON.stringify({ error: 'slow down', code: 'rate_limit' }), { status: 429 })
    }
    const related = (links[id] || []).map(([rid, relationKind]) => ({
      relationKind,
      anime: { id: String(rid), name: `Title ${rid}`, kind: kinds[rid] || 'tv', episodes: 12, duration: 24, poster: { mainUrl: `https://shikimori.io/uploads/poster/animes/${rid}/a.webp` } },
    }))
    return new Response(JSON.stringify({
      data: {
        anime: {
          id,
          name: `Title ${id}`,
          kind: kinds[id] || 'tv',
          episodes: 12,
          duration: 24,
          poster: { mainUrl: `https://shikimori.io/uploads/poster/animes/${id}/a.webp` },
          related,
        },
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return { requests }
}

// Каждый тест берёт модуль заново (свежий кеш в памяти) плюс чистый
// localStorage: иначе ответы из «цепочки 1..8» видны в соседнем тесте.
const load = async () => {
  const mod = await import(`../src/services/shikimori.js?t=${Math.random()}`)
  mod.clearShikiCache()
  return mod
}

test('цепочка из 8 сезонов собирается целиком, а не обрывается на первом', async () => {
  // Ровно тот случай из ТЗ: sequel в sequel, каждый узел — отдельный запрос.
  const links = {}
  for (let i = 1; i < 8; i += 1) links[String(i)] = [[String(i + 1), 'sequel']]
  const { requests } = mockChain(links)
  const { collectFranchise } = await load()

  const { entries, truncated, fetches } = await collectFranchise('1', { budget: 30 })

  assert.equal(entries.length, 8, 'должны найтись все 8 сезонов')
  assert.equal(fetches, 8)
  assert.equal(truncated, false)
  assert.deepEqual(entries.map((e) => e.id), ['1', '2', '3', '4', '5', '6', '7', '8'])
  assert.equal(new Set(requests).size, 8, 'каждый узел запрашивается один раз')
})

test('ветвление: prequel и side_story тоже раскрываются, character нет', async () => {
  const links = {
    '10': [['11', 'sequel'], ['12', 'side_story'], ['99', 'character']],
    '11': [['13', 'sequel']],
    '12': [['14', 'prequel']],
  }
  mockChain(links)
  const { collectFranchise } = await load()

  const { entries } = await collectFranchise('10', { budget: 30 })
  const ids = entries.map((e) => e.id)
  assert.deepEqual(ids.sort(), ['10', '11', '12', '13', '14'].sort())
  assert.ok(!ids.includes('99'), 'character не должен раскрываться в чужую франшизу')
})

test('бюджет ограничивает обход и честно помечает список неполным', async () => {
  const links = {}
  for (let i = 1; i < 20; i += 1) links[String(i)] = [[String(i + 1), 'sequel']]
  mockChain(links)
  const { collectFranchise } = await load()

  const { entries, truncated } = await collectFranchise('1', { budget: 5 })
  assert.equal(truncated, true)
  assert.ok(entries.length >= 5)
  assert.ok(entries.length < 20)
})

test('ошибка посреди обхода не стирает уже найденное и помечает неполноту', async () => {
  const links = {}
  for (let i = 1; i < 6; i += 1) links[String(i)] = [[String(i + 1), 'sequel']]
  mockChain(links, { failOn: '4' })
  const { collectFranchise } = await load()

  const { entries, truncated } = await collectFranchise('1', { budget: 30 })
  assert.equal(truncated, true)
  // «4» — тот самый узел, на котором запрос упал: он уже был найден через
  // связь от «3», поэтому остаётся в списке. А вот «5» и дальше — неизвестны.
  assert.deepEqual(entries.map((e) => e.id), ['1', '2', '3', '4'], 'найденное до сбоя остаётся')
  assert.ok(!entries.some((e) => e.id === '5'), 'обход дальше сбоя не продолжается')
})

test('429 при обходе повторяется, а не выбрасывает франшизу', async () => {
  const links = { '1': [['2', 'sequel']], '2': [['3', 'sequel']] }
  mockChain(links, { rateLimitOnce: new Set(['2']) })
  const { collectFranchise } = await load()

  const { entries, truncated } = await collectFranchise('1', { budget: 30 })
  assert.equal(truncated, false)
  assert.deepEqual(entries.map((e) => e.id), ['1', '2', '3'])
})

test('полнометражки раскрывают свои связи, как и сериалы', async () => {
  // Фильм в середине франшизы (например, «Меч чужака» у Demon Slayer)
  // не должен обрывать обход: обратной связи у него нет.
  const links = {
    '20': [['21', 'sequel'], ['22', 'sequel']],
    '21': [['23', 'sequel']],
    '22': [['77', 'sequel']],
  }
  const { requests } = mockChain(links, { kinds: { 21: 'tv', 22: 'movie' } })
  const { collectFranchise } = await load()

  const { entries } = await collectFranchise('20', { budget: 30 })
  const ids = entries.map((e) => e.id)
  assert.ok(ids.includes('22'), 'фильм попадает в список')
  assert.ok(ids.includes('77'), 'связи фильма тоже раскрываются')
  assert.ok(requests.includes('22'))
})

// ─── buildSyncSeasons: данные не должны переезжать между сезонами ───────────

test('вставка фильма в середину не сдвигает пересмотры и серии', async () => {
  const { buildSyncSeasons } = await import('../src/domain/seasonSync.js')
  // У пользователя: 1-й сезон (24 эп., 1 пересмотр) и 2-й (12 эп., 0).
  const existing = [
    { num: 1, episodes: 24, episodeDuration: 23, rewatchCount: 1, poster: 'p1.webp', shikiId: '1' },
    { num: 2, episodes: 12, episodeDuration: 23, rewatchCount: 3, poster: 'p3.webp', shikiId: '3' },
  ]
  // Shikimori отдаёт: сезон 1, фильм (новый, в середине), сезон 2.
  const entries = [
    { id: '1', episodes: 24, duration: 23, poster: 'p1.webp' },
    { id: '2', kind: 'movie', episodes: 1, duration: 110, poster: 'film.webp' },
    { id: '3', episodes: 12, duration: 23, poster: 'p3.webp' },
  ]
  const result = buildSyncSeasons(entries, existing)
  assert.equal(result.length, 3)
  assert.equal(result[0].rewatchCount, 1, 'пересмотр остался у первого сезона')
  assert.equal(result[0].episodes, 24)
  assert.equal(result[2].rewatchCount, 3, 'пересмотр остался у второго сезона, а не уехал на фильм')
  assert.equal(result[1].rewatchCount, 0, 'у нового фильма пересмотров нет')
  assert.equal(result[1].shikiId, '2')
})

test('старые записи без shikiId сопоставляются по постеру', async () => {
  const { buildSyncSeasons } = await import('../src/domain/seasonSync.js')
  const existing = [
    { num: 1, episodes: 13, rewatchCount: 2, poster: 'https://shikimori.io/uploads/poster/animes/1/a.webp' },
    { num: 2, episodes: 13, rewatchCount: 0, poster: 'https://shikimori.io/uploads/poster/animes/2/b.webp' },
  ]
  // Появился спецвыпуск ПЕРЕД первым сезоном — по номеру всё поехало бы.
  const entries = [
    { id: '9', episodes: 1, duration: 24, poster: 'https://shikimori.io/uploads/poster/animes/9/c.webp' },
    { id: '1', episodes: 13, duration: 24, poster: 'https://shikimori.io/uploads/poster/animes/1/a.webp' },
    { id: '2', episodes: 13, duration: 24, poster: 'https://shikimori.io/uploads/poster/animes/2/b.webp' },
  ]
  const result = buildSyncSeasons(entries, existing)
  assert.equal(result[0].rewatchCount, 0, 'спецвыпуск получил пустые значения')
  assert.equal(result[1].rewatchCount, 2, 'пересмотр остался у сезона с тем же постером')
  assert.equal(result[1].shikiId, '1', 'и получил свой shikiId')
})

test('сезон без постера и без shikiId сопоставляется по номеру', async () => {
  const { buildSyncSeasons } = await import('../src/domain/seasonSync.js')
  const existing = [{ num: 1, episodes: 25, episodeDuration: 24, rewatchCount: 1 }]
  const entries = [{ id: '555', episodes: 25, duration: 24, poster: 'new.webp' }]
  const result = buildSyncSeasons(entries, existing)
  assert.equal(result[0].rewatchCount, 1, 'заполненное значение сохранилось')
  assert.equal(result[0].poster, 'new.webp', 'пустой постер долился')
  assert.equal(result[0].shikiId, '555')
})

test('уже заполненные значения не перезаписываются при синхронизации', async () => {
  const { buildSyncSeasons } = await import('../src/domain/seasonSync.js')
  const existing = [{ num: 1, episodes: 24, episodeDuration: 23, rewatchCount: 2, poster: 'mine.webp', shikiId: '1' }]
  const entries = [{ id: '1', episodes: 99, duration: 50, poster: 'theirs.webp' }]
  const result = buildSyncSeasons(entries, existing)
  assert.equal(result[0].episodes, 24)
  assert.equal(result[0].episodeDuration, 23)
  assert.equal(result[0].poster, 'mine.webp')
})

test('сезон, пропавший из выдачи Shikimori, не теряется', async () => {
  const { keepOrphanSeasons } = await import('../src/domain/seasonSync.js')
  const synced = [{ num: 1, episodes: 12, shikiId: '1', poster: 'p1.webp' }]
  const existing = [
    { num: 1, episodes: 12, shikiId: '1', poster: 'p1.webp' },
    { num: 2, episodes: 12, rewatchCount: 4, shikiId: '2', poster: 'p2.webp' },
  ]
  const result = keepOrphanSeasons(synced, existing)
  assert.equal(result.length, 2)
  assert.equal(result[1].rewatchCount, 4, 'данные пропавшего сезона остались')
  assert.equal(result[1].num, 2)
})
