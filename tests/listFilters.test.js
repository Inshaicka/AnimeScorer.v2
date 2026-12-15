import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyFilters,
  flipSort,
  genreCounts,
  hasActiveFilters,
  parseSort,
  serializeSort,
  sortByField,
} from '../src/domain/listFilters.js'

const list = [
  { id: 'a', title: 'Монстр', genres: 'Психологическое, Триллер', finalScore: 10, avgScore: 9.25, createdAt: 1, totalMinutes: 1500, episodes: 74, bookmark: 'essay' },
  { id: 'b', title: 'Врата Штейна', genres: 'Фантастика', finalScore: 10, avgScore: 9.0, createdAt: 2, totalMinutes: 1200, episodes: 24, bookmark: null },
  { id: 'c', title: 'Фрирен', genres: 'Фэнтези', finalScore: 8.3, avgScore: 8.0, createdAt: 3, totalMinutes: 600, episodes: 28, bookmark: ['rewatch', 'essay'] },
  { id: 'd', title: 'Пустышка', genres: '', finalScore: 4.4, avgScore: 4.4, createdAt: 4, totalMinutes: 0, episodes: 0, bookmark: null },
]

test('старый формат сортировки читается и не ломается на мусоре', () => {
  assert.deepEqual(parseSort('avg_asc'), { field: 'avg', dir: 'asc' })
  assert.deepEqual(parseSort('final_desc'), { field: 'final', dir: 'desc' })
  assert.deepEqual(parseSort('что-то'), { field: 'date', dir: 'desc' })
  assert.equal(serializeSort({ field: 'title', dir: 'asc' }), 'title_asc')
  assert.equal(flipSort('final_desc'), 'final_asc')
  assert.equal(flipSort('final_asc'), 'final_desc')
})

test('числовые сортировки идут в ту сторону, которую обещает подпись', () => {
  // desc — большее сверху, asc — меньшее сверху. Именно тут была ошибка знака.
  // a и b делят итог 10, поэтому порядок между ними — по свежести: b новее a.
  assert.deepEqual(sortByField(list, 'final_desc').map((x) => x.id), ['b', 'a', 'c', 'd'])
  assert.deepEqual(sortByField(list, 'final_asc').map((x) => x.id), ['d', 'c', 'b', 'a'])
  assert.deepEqual(sortByField(list, 'minutes_desc').map((x) => x.id), ['a', 'b', 'c', 'd'])
})

test('сортировка по названию уважает русский алфавит', () => {
  const titles = sortByField(list, 'title_asc').map((x) => x.title)
  assert.deepEqual(titles, ['Врата Штейна', 'Монстр', 'Пустышка', 'Фрирен'])
  assert.deepEqual(
    sortByField(list, 'title_desc').map((x) => x.title),
    [...titles].reverse(),
  )
})

test('одинаковый балл не теряет хронологию: свежие выше', () => {
  // У a и b итог 10.0, у a дата раньше → b должен стоять первым.
  const ids = sortByField(list, 'final_desc').map((x) => x.id)
  assert.deepEqual(ids.slice(0, 2), ['b', 'a'])
  // Ровно та же дата — порядок не должен «прыгать» между вызовами.
  const twins = [
    { id: 'x', title: 'X', finalScore: 7, createdAt: 5 },
    { id: 'y', title: 'Y', finalScore: 7, createdAt: 5 },
  ]
  assert.deepEqual(sortByField(twins, 'final_desc').map((x) => x.id), ['x', 'y'])
})

test('жанр «психологическое» и «без жанра» фильтруются по ключевым словам', () => {
  assert.deepEqual(applyFilters(list, { genre: 'psychological' }).map((x) => x.id), ['a'])
  assert.deepEqual(applyFilters(list, { genre: 'other' }).map((x) => x.id), ['d'])
  assert.equal(applyFilters(list, { genre: 'all' }).length, 4)
  assert.equal(genreCounts(list).get('fantasy'), 1)
})

test('диапазон баллов понимает и код, и сохранённый объект', () => {
  assert.deepEqual(applyFilters(list, { score: 'hi' }).map((x) => x.id).sort(), ['a', 'b'])
  assert.deepEqual(applyFilters(list, { score: { value: 'hi' } }).map((x) => x.id).sort(), ['a', 'b'])
  assert.deepEqual(applyFilters(list, { score: { value: 'low' } }).map((x) => x.id), ['d'])
  assert.equal(applyFilters(list, { score: 'all' }).length, 4)
})

test('закладка работает и как строка, и как массив (старые данные)', () => {
  // В фикстуре a.bookmark — строка 'essay', c.bookmark — массив ['rewatch','essay'].
  assert.deepEqual(applyFilters(list, { bookmark: 'essay' }).map((x) => x.id).sort(), ['a', 'c'])
  assert.deepEqual(applyFilters(list, { bookmark: 'rewatch' }).map((x) => x.id), ['c'])
})

test('фильтры складываются, а признак «есть активные» не врёт', () => {
  const ids = applyFilters(list, { genre: 'fantasy', score: 'good', sort: 'final_desc' }).map((x) => x.id)
  assert.deepEqual(ids, ['c'])
  assert.equal(hasActiveFilters({ genre: 'all', score: 'all', bookmark: null }), false)
  assert.equal(hasActiveFilters({ genre: 'fantasy' }), true)
  assert.equal(hasActiveFilters({ bookmark: 'essay' }), true)
})

