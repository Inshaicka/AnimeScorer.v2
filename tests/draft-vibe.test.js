// Старый вайб при редактировании: запись без метки шкалы открывается в
// редакторе уже пересчитанной — той же формулой, что и миграция базы.
// Вся коллекция при этом не пересчитывается: правка касается одной записи.
import assert from 'node:assert/strict'
import test from 'node:test'
import { draftFromAnime } from '../src/domain/anime.js'
import { VIBE_SCALE_VERSION, appVibe } from '../src/data/vibe.js'
import { migrateAnimeVibe, migrateCollection } from '../src/domain/vibeMigration.js'

const base = {
  id: '1',
  title: 'Тест',
  poster: '',
  seasons: [{ num: 1, episodes: 12, episodeDuration: 24, rewindCount: 0, poster: '' }],
  episodes: 12,
  totalMinutes: 288,
  rewindCount: 0,
  story: 8,
  chars: 8,
  anim: 8,
  idea: 8,
  vibe: 2.0,
  avgScore: 8,
  finalScore: 16,
  notes: '',
  synopsis: '',
  genres: '',
  bookmark: null,
  createdAt: 1,
  updatedAt: 1,
}

test('draftFromAnime: ставка 2.0 без метки → коэффициент 1.5', () => {
  const draft = draftFromAnime({ ...base, vibe: 2.0 })
  assert.equal(draft.vibe, 1.5)
  assert.equal(draft.vibeScale, VIBE_SCALE_VERSION)
})

test('draftFromAnime: та же формула, что у миграции базы', () => {
  const bets = [1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0]
  for (const bet of bets) {
    const draft = draftFromAnime({ ...base, vibe: bet })
    const migrated = migrateAnimeVibe({ ...base, vibe: bet }).anime
    assert.equal(draft.vibe, migrated.vibe, `ставка ${bet}`)
    assert.equal(draft.vibe, appVibe(bet), `appVibe(${bet})`)
  }
})

test('результат совпадает с явной таблицей ТЗ', () => {
  const table = { 1.0: 1.0, 1.1: 1.0, 1.2: 1.1, 1.3: 1.1, 1.4: 1.2, 1.5: 1.2, 1.6: 1.3, 1.7: 1.3, 1.8: 1.4, 1.9: 1.4, 2.0: 1.5 }
  for (const [bet, expected] of Object.entries(table)) {
    assert.equal(draftFromAnime({ ...base, vibe: Number(bet) }).vibe, expected, `ставка ${bet}`)
  }
})

test('запись с меткой текущей шкалы не пересчитывается', () => {
  const draft = draftFromAnime({ ...base, vibe: 1.2, vibeScale: VIBE_SCALE_VERSION })
  assert.equal(draft.vibe, 1.2)
})

test('второе открытие редактора не сжимает значение дважды', () => {
  const first = draftFromAnime({ ...base, vibe: 1.4 })
  const again = draftFromAnime({ ...base, ...first, title: base.title, seasons: base.seasons })
  assert.equal(first.vibe, again.vibe)
})

test('draftFromAnime не трогает остальные поля записи', () => {
  const anime = { ...base, title: 'Фрирен', notes: '<p>заметка</p>', genres: 'фэнтези', synopsis: 'кратко' }
  const draft = draftFromAnime(anime)
  assert.equal(draft.title, 'Фрирен')
  assert.equal(draft.notes, '<p>заметка</p>')
  assert.equal(draft.genres, 'фэнтези')
  assert.equal(draft.synopsis, 'кратко')
  assert.equal(draft.seasons[0].episodes, 12)
})

test('массовый пересчёт не запускается сам: соседние записи остаются как были', () => {
  const list = [
    { ...base, id: '1', vibe: 2.0 },
    { ...base, id: '2', vibe: 1.6 },
    { ...base, id: '3', vibe: 1.2, vibeScale: VIBE_SCALE_VERSION },
  ]
  // открыли только первую
  draftFromAnime(list[0])
  assert.equal(list[1].vibe, 1.6, 'вторая запись не изменилась')
  assert.equal(list[1].vibeScale, undefined)
  assert.equal(list[0].vibe, 2.0, 'исходная запись тоже не мутирована')
})

test('migrateCollection по-прежнему пересчитывает и считает изменения', () => {
  const list = [{ ...base, id: '1', vibe: 2.0 }, { ...base, id: '2', vibe: 1.2, vibeScale: VIBE_SCALE_VERSION }]
  const { list: migrated, changed } = migrateCollection(list)
  assert.equal(changed, 1)
  assert.equal(migrated[0].vibe, 1.5)
  assert.equal(migrated[1].vibe, 1.2)
})
