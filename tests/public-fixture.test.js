import test from 'node:test'
import assert from 'node:assert/strict'
import { validateBackup, serializeAnimes, buildCloudExport } from '../src/services/backup.js'
import { migrateCollection } from '../src/domain/vibeMigration.js'

const example = [{ id: 'example-1', title: 'Вымышленный пример', poster: '', seasons: [{ num: 1, episodes: 12, episodeDuration: 24, rewindCount: 0, poster: '' }], episodes: 12, totalMinutes: 300, rewindCount: 0, story: 8, chars: 8, anim: 8, idea: 8, vibe: 1.6, avgScore: 8, finalScore: 10, notes: 'Тестовая заметка', synopsis: '', genres: '', createdAt: 1, updatedAt: 1 }]

test('синтетический бэкап сохраняет поля и длительность при импорте и экспорте', () => {
  const { valid, invalid } = validateBackup(example)
  assert.equal(invalid, 0)
  assert.equal(valid.length, 1)
  const exported = JSON.parse(serializeAnimes(valid))
  assert.equal(exported[0].totalMinutes, 300)
  assert.equal(exported[0].notes, 'Тестовая заметка')
  assert.equal(exported[0].seasons.length, 1)
  assert.equal(buildCloudExport(valid)[0].notes, '')
})

test('синтетический старый бэкап мигрирует vibe по формуле', () => {
  const { valid } = validateBackup(example)
  const { list, changed } = migrateCollection(valid)
  assert.equal(changed, 1)
  assert.equal(list[0].vibe, 1.3)
  assert.equal(list[0].vibeScale, 3)
})
