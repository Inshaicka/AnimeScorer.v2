import test from 'node:test'
import assert from 'node:assert/strict'
import { shikiId, exactSearchMatch, makeTagChange, applyTagChanges } from '../src/domain/adminTags.js'
import { collectShikimoriTags } from '../src/services/adminTags.js'

test('ID извлекается только из проверенных данных первого сезона', () => {
  assert.equal(shikiId({ seasons: [{ shikiId: '123' }] }), '123')
  assert.equal(shikiId({ poster: 'https://shikimori.one/uploads/poster/animes/19/main.jpg' }), '19')
  assert.equal(shikiId({ poster: 'https://evil.test/uploads/poster/animes/19/main.jpg' }), '')
  assert.equal(shikiId({ seasons: [{}, { shikiId: '19' }] }), '')
})

test('поиск использует только однозначное полное совпадение', () => {
  const candidates = [{ id: '1', title: 'Монстр' }, { id: '2', title: 'Монстр 2' }]
  assert.equal(exactSearchMatch('монстр', candidates).id, '1')
  assert.equal(exactSearchMatch('Мон', candidates), null)
  assert.equal(exactSearchMatch('Монстр', [...candidates, { id: '3', title: 'Монстр' }]), null)
})

test('пустой ответ никогда не стирает теги', () => {
  assert.equal(makeTagChange({ id: '1', shikimoriTags: ['романтика'] }, { genres: '' }), null)
})

test('массовая проверка отделена от сохранения и пропускает неоднозначные', async () => {
  const animes = [{ id: '1', title: 'Первый', shikiId: '42', genres: 'свои' }, { id: '2', title: 'Другой' }]
  const result = await collectShikimoriTags(animes, { delay: 0,
    related: async (id) => ({ base: { id, genres: 'Драма, Романтика' } }),
    search: async () => [{ id: '4', title: 'Другое название' }],
  })
  assert.equal(result.changes.length, 1)
  assert.deepEqual(result.changes[0].tags, ['Драма', 'Романтика'])
  assert.equal(result.skipped.length, 1)
  assert.equal(animes[0].genres, 'свои')
  assert.equal(animes[0].shikimoriTags, undefined)
})

test('при ограничении сервиса проверка останавливается, не отправляя сотни запросов', async () => {
  const err = Object.assign(new Error('лимит'), { code: 'rate_limit' })
  const result = await collectShikimoriTags([{ id: '1', title: 'A' }, { id: '2', title: 'B' }], { delay: 0, search: async () => { throw err } })
  assert.equal(result.processed, 1)
  assert.equal(result.stopped, true)
  assert.equal(result.errors.length, 1)
})

test('запись сохраняет личные данные и не перезаписывает изменённые после проверки теги или идентичность', () => {
  const anime = { id: '1', title: 'Первый', genres: 'Мои жанры', notes: 'моя заметка', shikiId: '42' }
  const change = makeTagChange(anime, { id: '42', genres: 'Драма' })
  const applied = applyTagChanges([anime], [change], 100)
  assert.deepEqual(applied[0].shikimoriTags, ['Драма'])
  assert.equal(applied[0].genres, 'Мои жанры')
  assert.equal(applied[0].notes, 'моя заметка')
  assert.equal(applied[0].updatedAt, 100)
  assert.equal(applyTagChanges([{ ...anime, shikimoriTags: ['Другие'] }], [change], 100)[0].shikimoriTags[0], 'Другие')
  assert.equal(applyTagChanges([{ ...anime, title: 'Изменённый' }], [change], 100)[0].shikimoriTags, undefined)
})
