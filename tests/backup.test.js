import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { normalizeAnime } from '../src/domain/anime.js'
import { validateBackup, serializeAnimes, stripPosters, buildCloudExport, countNotes } from '../src/services/backup.js'
import { buildStats } from '../src/domain/stats.js'
import { watchTime } from '../src/domain/time.js'

const BACKUP = process.env.ANIME_SCORER_BACKUP || new URL('../anime-scorer_2026-12-07.json', import.meta.url)
const skip = !existsSync(BACKUP) && 'исходный бэкап не найден; регрессия запускается только локально'

test('реальный бэкап: все поля, формулы и сезоны сохраняются один в один', { skip }, () => {
  const raw = JSON.parse(readFileSync(BACKUP, 'utf8'))
  const { valid, invalid } = validateBackup(raw)
  assert.equal(raw.length, 235)
  assert.equal(invalid, 0)
  assert.equal(valid.length, 235)

  const serialized = JSON.parse(serializeAnimes(valid))
  for (let i = 0; i < raw.length; i += 1) {
    for (const key of Object.keys(raw[i])) {
      if (key === 'bookmark') continue
      assert.deepEqual(serialized[i][key], normalizeAnime(raw[i])[key], `поле ${key} тайтла ${raw[i].title}`)
    }
    assert.equal(serialized[i].avgScore, raw[i].avgScore)
    assert.equal(serialized[i].finalScore, raw[i].finalScore)
    assert.equal(serialized[i].seasons.length, raw[i].seasons.length)
    assert.equal(serialized[i].notes, raw[i].notes)
  }
  assert.equal(serialized.reduce((acc, a) => acc + a.seasons.length, 0), 412)
})

test('реальный бэкап: totalMinutes не пересчитывается и не теряется', { skip }, () => {
  const raw = JSON.parse(readFileSync(BACKUP, 'utf8'))
  const { valid } = validateBackup(raw)
  let mismatches = 0
  for (const anime of valid) {
    const computed = anime.seasons.reduce((acc, s) => acc + s.episodes * s.episodeDuration, 0)
    if (computed !== anime.totalMinutes) mismatches += 1
  }
  // 16 записей исторически имели несогласованные длительности — их нельзя «починить» потерей данных.
  assert.equal(mismatches, 16)
})

test('реальный бэкап: статистика и время считаются без исключений', { skip }, () => {
  const raw = JSON.parse(readFileSync(BACKUP, 'utf8'))
  const { valid } = validateBackup(raw)
  const stats = buildStats(valid)
  assert.equal(stats.total, 235)
  assert.ok(stats.allMinutes > 0)
  assert.ok(stats.episodesEquivalent > 0)
  assert.ok(Number.isFinite(stats.avgAverage))
  for (const anime of valid) {
    const time = watchTime(anime)
    assert.ok(Number.isFinite(time.allMinutes))
    assert.ok(time.allMinutes >= time.baseMinutes)
  }
})

test('реальный бэкап: облачная копия удаляет base64, но не Shikimori', { skip }, () => {
  const raw = JSON.parse(readFileSync(BACKUP, 'utf8'))
  const { valid } = validateBackup(raw)
  const cloud = stripPosters(valid)
  const dataUrls = cloud.flatMap((a) => [a.poster, ...a.seasons.map((s) => s.poster)]).filter((url) => url.startsWith('data:'))
  assert.equal(dataUrls.length, 0)
  const shiki = cloud.flatMap((a) => [a.poster, ...a.seasons.map((s) => s.poster)]).filter((url) => url.includes('shikimori'))
  assert.ok(shiki.length > 600)
})

test('реальный бэкап: облачная копия не содержит заметок', { skip }, () => {
  const raw = JSON.parse(readFileSync(BACKUP, 'utf8'))
  const { valid } = validateBackup(raw)
  const notesCount = countNotes(valid)
  assert.ok(notesCount > 50, `ожидалось много заметок, есть ${notesCount}`)
  const cloud = buildCloudExport(valid)
  assert.equal(cloud.length, valid.length)
  assert.equal(countNotes(cloud), 0)
  assert.ok(cloud.every((anime) => anime.notes === ''))
  assert.ok(cloud.every((anime) => anime.synopsis === ''))
  assert.ok(cloud.every((anime) => anime.genres === ''))
  // Названия, оценки, сезоны и закладки остаются на месте.
  assert.deepEqual(cloud.map((a) => a.title), valid.map((a) => a.title))
  assert.deepEqual(cloud.map((a) => a.finalScore), valid.map((a) => a.finalScore))
  assert.deepEqual(cloud.map((a) => a.seasons.length), valid.map((a) => a.seasons.length))
  assert.deepEqual(cloud.map((a) => a.bookmark ?? null), valid.map((a) => a.bookmark ?? null))
  // base64 нет, ссылки Shikimori есть.
  const urls = cloud.flatMap((a) => [a.poster, ...a.seasons.map((s) => s.poster)])
  assert.equal(urls.filter((url) => url.startsWith('data:')).length, 0)
  assert.ok(urls.filter((url) => url.includes('shikimori')).length > 600)
})

test('реальный бэкап: закладки не теряются при импорте', { skip }, () => {
  const raw = JSON.parse(readFileSync(BACKUP, 'utf8'))
  const { valid } = validateBackup(raw)
  const withBookmarks = valid.filter((a) => a.bookmark)
  assert.equal(withBookmarks.length, 22)
  const nullBookmark = raw.filter((a) => 'bookmark' in a && a.bookmark === null)
  assert.equal(nullBookmark.length, 1)
  assert.equal(valid.find((a) => a.id === nullBookmark[0].id).bookmark ?? null, null)
})
