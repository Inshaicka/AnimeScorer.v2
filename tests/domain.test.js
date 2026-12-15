import test from 'node:test'
import assert from 'node:assert/strict'
import { computeScores, displayScore, scoreTone } from '../src/domain/scoring.js'
import { watchTime, baseMinutes, totalEpisodes, totalRewatches, formatMinutes } from '../src/domain/time.js'
import { deriveTotals, normalizeAnime, draftToAnime, normalizeSeason, sortAnimes, findDuplicate, inflationWarning, mainSeasonPoster, posterSrc, legacyDraftToForm } from '../src/domain/anime.js'
import { bucketOf, matchGenres, groupBenchmarks, benchmarkField } from '../src/domain/benchmarks.js'
import { buildStats, distribution, genreCounts } from '../src/domain/stats.js'
import { validateBackup, stripPosters, serializeAnimes } from '../src/services/backup.js'
import { CRITERIA_GUIDE } from '../src/data/criteria.js'
import { VIBE_MAP } from '../src/data/vibe.js'
import { BENCHMARK_GENRES } from '../src/data/benchmarks.js'

const anime = (overrides = {}) => ({
  id: '1', title: 'Тест', poster: '', seasons: [], episodes: 0, totalMinutes: 0, rewatchCount: 0,
  story: 8, chars: 8, anim: 8, idea: 8, vibe: 1.5, avgScore: 8, finalScore: 10, notes: '', synopsis: '',
  genres: '', createdAt: 1, updatedAt: 1, ...overrides,
})

test('формула: средний балл и итог ограничены десяткой', () => {
  assert.deepEqual(computeScores({ story: 10, chars: 10, anim: 10, idea: 10, vibe: 2 }), { avgScore: 10, finalScore: 10 })
  const scores = computeScores({ story: 7, chars: 8, anim: 9, idea: 10, vibe: 1.4 })
  assert.equal(scores.avgScore, 8.5)
  assert.ok(Math.abs(scores.finalScore - 10) < 1e-9)
  const lower = computeScores({ story: 5, chars: 5, anim: 5, idea: 5, vibe: 1 })
  assert.equal(lower.finalScore, 5)
})

test('итог никогда не ниже среднего балла (вайб от 1.0)', () => {
  for (const vibe of [1, 1.1, 1.5, 2]) {
    const { avgScore, finalScore } = computeScores({ story: 6, chars: 7, anim: 8, idea: 9, vibe })
    assert.ok(finalScore >= avgScore - 1e-9)
  }
})

test('отображение и тон оценки', () => {
  assert.equal(displayScore(8.25), '8.3')
  assert.equal(displayScore(NaN), '—')
  assert.equal(scoreTone(10), 'gold')
  assert.equal(scoreTone(8.2), 'mint')
  assert.equal(scoreTone(6), 'amber')
  assert.equal(scoreTone(3), 'rose')
})

test('время: база, пересмотры и эквивалент по 20 минут', () => {
  const a = anime({ seasons: [
    normalizeSeason({ num: 1, episodes: 12, episodeDuration: 24, rewatchCount: 1 }),
    normalizeSeason({ num: 2, episodes: 12, episodeDuration: 24, rewatchCount: 0 }),
  ] })
  assert.equal(baseMinutes(a), 576)
  const time = watchTime(a)
  assert.equal(time.allMinutes, 864)
  assert.equal(time.equivalentEpisodes, Math.round(864 / 20))
  assert.equal(totalEpisodes(a), 24)
  assert.equal(totalRewatches(a), 1)
  assert.equal(formatMinutes(864), '14 ч 24 мин')
})

test('время: сохранённый totalMinutes не затирается нулями сезонов', () => {
  const a = anime({ seasons: [normalizeSeason({ num: 1, episodes: 25, episodeDuration: 0 })], totalMinutes: 600 })
  assert.equal(baseMinutes(a), 600)
  assert.equal(watchTime(a).allMinutes, 600)
  const totals = deriveTotals(a.seasons, a)
  assert.equal(totals.totalMinutes, 600)
})

test('время: пустые сезоны опираются на глобальный счётчик пересмотров', () => {
  const a = anime({ seasons: [], totalMinutes: 100, rewatchCount: 2 })
  assert.equal(watchTime(a).allMinutes, 300)
})

test('нормализация импорта не теряет поля и чинит типы', () => {
  const raw = {
    id: 5, title: 'Имя', poster: null, story: '8.5', chars: 7, anim: '9', idea: 10, vibe: '1.6',
    avgScore: '8.625', finalScore: '10', seasons: [{ num: '1', episodes: '12', episodeDuration: '23', rewatchCount: '1', poster: null }],
    notes: '<p>x</p>', bookmark: 'essay', extraField: 'keep me', createdAt: '1700000000000',
  }
  const a = normalizeAnime(raw)
  assert.equal(a.id, '5')
  assert.equal(a.story, 8.5)
  assert.equal(a.vibe, 1.6)
  assert.equal(a.seasons[0].episodes, 12)
  assert.equal(a.extraField, 'keep me')
  assert.equal(a.bookmark, 'essay')
  assert.equal(a.createdAt, 1700000000000)
  assert.equal(normalizeAnime({ ...raw, bookmark: 'nope' }).bookmark ?? null, null)
})

test('сборка аниме из черновика сохраняет createdAt и считает итоги', () => {
  const draft = {
    title: '  Новый тайтл  ', poster: '', story: 9, chars: 8, anim: 8, idea: 9, vibe: 1.3,
    notes: '', synopsis: ' описание ', genres: ' Драма, Фэнтези ',
    seasons: [normalizeSeason({ num: 1, episodes: 13, episodeDuration: 24, rewatchCount: 2, poster: 'https://shikimori.io/uploads/poster/animes/1/main.webp' })],
    bookmark: 'rewatch',
  }
  const built = draftToAnime(draft, { id: '42', createdAt: 111 })
  assert.equal(built.id, '42')
  assert.equal(built.createdAt, 111)
  assert.equal(built.title, 'Новый тайтл')
  assert.equal(built.episodes, 13)
  assert.equal(built.rewatchCount, 2)
  assert.equal(built.totalMinutes, 312)
  assert.equal(built.avgScore, 8.5)
  assert.equal(built.finalScore, 10)
  assert.equal(built.genres, 'Драма, Фэнтези')
  assert.equal(built.poster, draft.seasons[0].poster)
  assert.ok(built.updatedAt >= 111)
})

test('сортировки и дубликаты', () => {
  const list = [anime({ id: 'a', title: 'Альфа', createdAt: 1, avgScore: 7, finalScore: 8 }), anime({ id: 'b', title: 'Бета', createdAt: 2, avgScore: 9, finalScore: 9 }), anime({ id: 'c', title: 'Гамма', createdAt: 3, avgScore: 7, finalScore: 10 })]
  assert.deepEqual(sortAnimes(list, 'date_desc').map((x) => x.id), ['c', 'b', 'a'])
  assert.deepEqual(sortAnimes(list, 'date_asc').map((x) => x.id), ['a', 'b', 'c'])
  assert.deepEqual(sortAnimes(list, 'avg_desc').map((x) => x.id), ['b', 'c', 'a'])
  assert.deepEqual(sortAnimes(list, 'final_asc').map((x) => x.id), ['a', 'b', 'c'])
  assert.equal(findDuplicate(list, ' альфа ')?.id, 'a')
  assert.equal(findDuplicate(list, 'альфа', 'a'), null)
  assert.equal(findDuplicate(list, 'не существует'), null)
})

test('предупреждение об инфляции: ровно 10 последних выше 8', () => {
  const high = Array.from({ length: 10 }, (_, i) => anime({ id: String(i), createdAt: i, finalScore: 8.5 + i * 0.01 }))
  assert.equal(inflationWarning(high), true)
  assert.equal(inflationWarning(high.slice(0, 9)), false)
  assert.equal(inflationWarning([...high.slice(0, 9), anime({ id: 'x', createdAt: 99, finalScore: 8 })]), false)
})

test('постеры Shikimori идут через прокси, base64 — нет', () => {
  const url = 'https://shikimori.io/uploads/poster/animes/20/main.webp'
  assert.match(posterSrc(url), /^\/shiki\/img\?url=/)
  assert.equal(posterSrc('data:image/png;base64,AAA'), 'data:image/png;base64,AAA')
  assert.equal(posterSrc('https://example.com/a.png'), 'https://example.com/a.png')
  assert.equal(mainSeasonPoster([{ poster: '' }, { poster: 'x' }]), 'x')
})

test('эталоны: жанры, округление и группы', () => {
  assert.deepEqual(matchGenres(anime({ genres: 'Романтика, Драма' })), ['romance', 'drama'])
  assert.deepEqual(matchGenres(anime({ genres: 'Макото Синкай' })), ['sinkai'])
  assert.deepEqual(matchGenres(anime({ genres: '' })), ['other'])
  assert.deepEqual(matchGenres(anime({ genres: 'Кулинария' })), ['other'])
  assert.equal(bucketOf(9.6), 10)
  assert.equal(bucketOf(0), 1)
  assert.equal(bucketOf(NaN), 1)
  const buckets = groupBenchmarks([anime({ id: 'a', avgScore: 9.5 }), anime({ id: 'b', avgScore: 10 })], 'avg')
  assert.equal(buckets[0].score, 10)
  assert.deepEqual(buckets[0].items.map((x) => x.id), ['b', 'a'])
  assert.equal(benchmarkField(anime({ story: 4 }), 'story'), 4)
  assert.equal(BENCHMARK_GENRES.at(-1).key, 'other')
})

test('статистика: распределение с полом 1..10 и без NaN', () => {
  const list = [anime({ id: 'a', finalScore: 10, avgScore: 9.9, genres: 'Драма, Комедия' }), anime({ id: 'b', finalScore: 0, avgScore: 0, genres: 'Драма' }), anime({ id: 'c', finalScore: 7.4, avgScore: 7.4, genres: '' })]
  const dist = distribution(list, 'finalScore')
  assert.deepEqual(dist.map((x) => x.count), [1, 0, 0, 0, 0, 0, 1, 0, 0, 1])
  const stats = buildStats(list)
  assert.equal(stats.total, 3)
  assert.equal(stats.avgFinal, (10 + 0 + 7.4) / 3)
  assert.deepEqual(genreCounts(list)[0], { name: 'Драма', count: 2 })
})

test('валидация импорта: частичный бэкап, дубли и мусор', () => {
  const valid = { id: '1', title: 'Ok', story: 5, chars: 5, anim: 5, idea: 5, vibe: 1 }
  const result = validateBackup([valid, { ...valid }, { id: '', title: 'X' }, { id: '2', title: 'Без оценок' }, null, 'строка'])
  assert.equal(result.valid.length, 1)
  assert.equal(result.invalid, 4)
  assert.equal(result.valid[0].avgScore, 5)
  assert.equal(result.valid[0].finalScore, 5)
  assert.equal(validateBackup({ animes: [valid] }).valid.length, 1)
  assert.ok(validateBackup({ foo: 1 }).error)
})

test('экспорт сохраняет HTML заметок, облачная копия убирает только data:', () => {
  const list = [anime({ notes: '<p><b>спойлер</b></p>', poster: 'data:image/png;base64,AAA', seasons: [normalizeSeason({ num: 1, poster: 'data:image/png;base64,BBB' }), normalizeSeason({ num: 2, poster: 'https://shikimori.io/uploads/poster/animes/1/main.webp' })] })]
  const serialized = JSON.parse(serializeAnimes(list))
  assert.equal(serialized[0].notes, '<p><b>спойлер</b></p>')
  const cloud = stripPosters(list)
  assert.equal(cloud[0].poster, '')
  assert.equal(cloud[0].seasons[0].poster, '')
  assert.match(cloud[0].seasons[1].poster, /shikimori/)
  assert.equal(cloud[0].notes, '<p><b>спойлер</b></p>')
})

test('старый черновик восстанавливается со строковыми значениями', () => {
  const legacy = { title: 'Черновик', story: '7', chars: '8', anim: '9', idea: '10', vibe: '1.7', seasons: [{ num: 1, episodes: 12, episodeDuration: 24, rewatchCount: 0, poster: '' }] }
  const form = legacyDraftToForm(legacy)
  assert.equal(form.story, 7)
  // Старый черновик с vibe 1.7 по формуле «÷ 2 + 0.5» становится 1.3.
  assert.equal(form.vibe, 1.3)
  assert.equal(form.seasons.length, 1)
  assert.equal(legacyDraftToForm(null).seasons.length, 1)
})

test('справочник критериев, вайб-карта и жанры полны', () => {
  assert.equal(CRITERIA_GUIDE.find((x) => x.id === 'story').levels.length, 6)
  assert.equal(CRITERIA_GUIDE.find((x) => x.id === 'vibe').levels.length, 6)
  assert.deepEqual(CRITERIA_GUIDE.find((x) => x.id === 'story').levels.map((l) => l.score), ['10', '8-9', '6-7', '5', '3-4', '1-2'])
  assert.equal(Object.keys(VIBE_MAP).length, 6)
  assert.match(VIBE_MAP['1.5'], /Шедевр/)
  assert.equal(BENCHMARK_GENRES.length, 14)
})

test('«все сезоны»: сборка франшизы не затирает ручные данные', async () => {
  const { buildSyncSeasons, defaultSelectedIds, syncSummary } = await import('../src/domain/seasonSync.js')
  const entries = [
    { id: '1', title: 'S1', kind: 'tv', episodes: 12, duration: 24, poster: 'p1', isRoot: true, date: '2010-01-01' },
    { id: '2', title: 'OVA', kind: 'ova', episodes: 2, duration: 28, poster: 'p2', date: '2011-01-01' },
    { id: '3', title: 'S2', kind: 'tv', episodes: 13, duration: 24, poster: 'p3', date: '2013-01-01' },
  ]
  const existing = [
    normalizeSeason({ num: 1, episodes: 12, episodeDuration: 24, rewatchCount: 2, poster: 'manual' }),
    normalizeSeason({ num: 2, episodes: 0, episodeDuration: 0, rewatchCount: 1 }),
  ]
  const seasons = buildSyncSeasons(entries, existing)
  assert.equal(seasons.length, 3)
  assert.equal(seasons[0].poster, 'manual')
  assert.equal(seasons[0].rewatchCount, 2)
  assert.equal(seasons[1].episodes, 2)
  assert.equal(seasons[1].episodeDuration, 28)
  assert.equal(seasons[1].rewatchCount, 1)
  assert.equal(seasons[2].episodes, 13)
  assert.equal(seasons[2].num, 3)
  const summary = syncSummary(seasons, existing)
  assert.equal(summary.filledEpisodes, 2)
  assert.equal(summary.filledPoster, 2)
  const selected = defaultSelectedIds(entries)
  assert.deepEqual([...selected].sort(), ['1', '3'])
})

test('«все сезоны»: лимит в 20 сезонов соблюдается', async () => {
  const { buildSyncSeasons } = await import('../src/domain/seasonSync.js')
  const entries = Array.from({ length: 26 }, (_, i) => ({ id: String(i), kind: 'tv', episodes: 1, duration: 20, poster: '' }))
  const seasons = buildSyncSeasons(entries, [])
  assert.equal(seasons.length, 20)
  assert.equal(seasons[19].num, 20)
})
