import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addTombstone,
  buildSyncPayload,
  canPush,
  cloudIsNewer,
  isDeleted,
  latestUpdate,
  mergeCollections,
  normalizeTombstones,
  pruneTombstones,
} from '../src/domain/sync.js'

const anime = (id, updatedAt, extra = {}) => ({ id: String(id), title: `T${id}`, createdAt: 1000, updatedAt, ...extra })

test('слияние по id: побеждает более поздний updatedAt', () => {
  const local = [anime(1, 2000, { title: 'локальный' }), anime(2, 500)]
  const cloud = [anime(1, 3000, { title: 'облачный' }), anime(3, 100)]
  const { list, stats } = mergeCollections(local, cloud)

  assert.equal(list.find((x) => x.id === '1').title, 'облачный', 'облако новее — его версия')
  assert.equal(list.find((x) => x.id === '2').title, 'T2', 'новое локальное сохранилось')
  assert.equal(list.find((x) => x.id === '3').title, 'T3', 'новое облачное добавилось')
  assert.equal(stats.updated, 1)
  assert.equal(stats.added, 1)
})

test('локальная правка новее облачной не затирается', () => {
  const local = [anime(1, 5000, { title: 'свежая правка' })]
  const cloud = [anime(1, 1000, { title: 'старое' })]
  const { list } = mergeCollections(local, cloud)
  assert.equal(list[0].title, 'свежая правка')
})

test('удаление сильнее любой версии и не воскресает из облака', () => {
  const tombstones = { 5: 9999 }
  const local = []
  const cloud = [anime(5, 1000), anime(6, 1000)]
  const { list, stats } = mergeCollections(local, cloud, tombstones)
  assert.equal(list.length, 1)
  assert.equal(list[0].id, '6')
  assert.equal(stats.removed, 1)
})

test('правка, сделанная ПОСЛЕ удаления, живёт', () => {
  const tombstones = { 7: 1000 }
  const item = anime(7, 2000)
  assert.equal(isDeleted('7', tombstones, item), false)
  const { list } = mergeCollections([item], [], tombstones)
  assert.equal(list.length, 1, 'более новая правка отменяет старую метку')
})

test('пустая локальная база не отправляется в облако без подтверждения', () => {
  assert.deepEqual(canPush([], { cloudCount: 235 }), { ok: false, reason: 'empty-local' })
  assert.deepEqual(canPush([], { cloudCount: 235, force: true }), { ok: true })
  assert.deepEqual(canPush([], { cloudCount: 0 }), { ok: true }, 'пустое облако — отправлять нечего, но и не опасно')
  assert.deepEqual(canPush([anime(1, 1)], { cloudCount: 235 }), { ok: true })
})

test('встроенный seed не уходит поверх облачных данных', () => {
  assert.deepEqual(canPush([anime(1, 1)], { seed: true, cloudCount: 10 }), { ok: false, reason: 'seed-over-cloud' })
  assert.deepEqual(canPush([anime(1, 1)], { seed: true, cloudCount: 0 }), { ok: true })
})

test('payload синхронизации — полная копия, включая заметки и метки удалений', () => {
  const withNotes = [anime(1, 1, { notes: '<p>важный текст</p>', synopsis: 'описание', genres: 'Драма' })]
  const payload = buildSyncPayload(withNotes, { tombstones: { 9: 123 }, deviceId: 'dev-a' })
  assert.equal(payload.animes[0].notes, '<p>важный текст</p>')
  assert.equal(payload.animes[0].synopsis, 'описание')
  assert.equal(payload.tombstones['9'], 123)
  assert.equal(payload.deviceId, 'dev-a')
  assert.equal(payload.syncVersion, 1)
})

test('облако считается новее, только если реально новее', () => {
  const local = [anime(1, 5000)]
  assert.equal(cloudIsNewer(local, { updatedAt: 9000, animes: [anime(1, 9000)] }, 5000), true)
  assert.equal(cloudIsNewer(local, { updatedAt: 5000, animes: local }, 5000), false)
  assert.equal(cloudIsNewer(local, null, 5000), false)
})

test('метки удалений добавляются, читаются и чистятся по возрасту', () => {
  const marks = addTombstone({ 1: 100 }, '2', 200)
  assert.deepEqual(marks, { 1: 100, 2: 200 })
  const old = pruneTombstones({ 1: 1000, 2: 9999999999999 }, { olderThan: 5000, now: 10000 })
  assert.equal(old['1'], undefined, 'старая метка удалена')
  assert.equal(old['2'], 9999999999999)
  assert.deepEqual(normalizeTombstones({ a: 'x', b: 5 }), { b: 5 })
})

test('latestUpdate берёт максимум по базе', () => {
  assert.equal(latestUpdate([anime(1, 500), anime(2, 9000)]), 9000)
  assert.equal(latestUpdate([]), 0)
})

test('дубли и мусор во входных данных не ломают слияние', () => {
  const { list } = mergeCollections([null, {}, anime(1, 5)], [undefined, { id: '' }, anime(1, 6)])
  assert.equal(list.length, 1)
  assert.equal(list[0].updatedAt, 6)
})
