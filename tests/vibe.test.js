import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
const realBackup = process.env.ANIME_SCORER_BACKUP || new URL('../anime-scorer_2026-12-07.json', import.meta.url)
const skipRealBackup = !existsSync(realBackup) && 'личный бэкап не предоставлен'
import {
  VIBE_MAP, VIBE_SCALE_VERSION, appVibe, clampVibe, mapLegacyVibe, mapV2ToV3,
  vibeDescription, vibeOutcome, scaleOf,
} from '../src/data/vibe.js'
import { migrateAnimeVibe, migrateCollection, migrateDraftVibe, needsVibeMigration } from '../src/domain/vibeMigration.js'
import { normalizeAnime, draftToAnime, createEmptyDraft, legacyDraftToForm, hasNoteContent, keepNotes } from '../src/domain/anime.js'
import { validateBackup } from '../src/services/backup.js'
import { computeScores } from '../src/domain/scoring.js'
import { CRITERIA_GUIDE } from '../src/data/criteria.js'

const base = {
  id: '1', title: 'Тест', poster: '', seasons: [], episodes: 12, totalMinutes: 288, rewatchCount: 0,
  story: 8, chars: 8, anim: 8, idea: 8, vibe: 1.6, notes: '', synopsis: '', genres: '',
  createdAt: 1, updatedAt: 1,
}

// Формула пользователя: round((x * 10) // 2 / 10 + 0.5, 1).
// Целочисленное деление — самой ставки (x·10), поэтому полшага у пар.
const formula = (x) => Math.round((Math.floor((Math.round(Number(x) * 10)) / 2) / 10 + 0.5) * 10) / 10

test('формула «нацело ÷ 2 + 0.5»: таблица ставок 1.0–2.0', () => {
  const table = {
    1.0: 1.0, 1.1: 1.0, 1.2: 1.1, 1.3: 1.1, 1.4: 1.2, 1.5: 1.2,
    1.6: 1.3, 1.7: 1.3, 1.8: 1.4, 1.9: 1.4, 2.0: 1.5,
  }
  for (const [bet, expected] of Object.entries(table)) {
    assert.equal(appVibe(Number(bet)), expected, `ставка ${bet}`)
    assert.equal(formula(Number(bet)), expected, `эталонная формула ${bet}`)
    assert.equal(mapLegacyVibe(Number(bet)), expected, `mapLegacyVibe ${bet}`)
  }
})

test('формула совпадает с записью round((x*10)//2/10+0.5, 1) на всём диапазоне', () => {
  for (let i = 10; i <= 20; i += 1) {
    const x = i / 10
    assert.equal(appVibe(x), formula(x), `x=${x}`)
  }
  // Дробные ставки тоже подчиняются формуле.
  assert.equal(appVibe(1.55), formula(1.55))
  assert.equal(appVibe(1.99), formula(1.99))
  assert.equal(appVibe(0.4), 1.0)
  assert.equal(appVibe(3), 1.5)
})

test('новая шкала: шесть коэффициентов, описания и «в контексте итога»', () => {
  assert.deepEqual(Object.keys(VIBE_MAP), ['1.0', '1.1', '1.2', '1.3', '1.4', '1.5'])
  assert.equal(VIBE_SCALE_VERSION, 3)
  assert.match(vibeDescription(1.5), /Шедевр/)
  assert.match(vibeDescription(1.0), /Не моё/)
  assert.match(vibeOutcome(1.5), /максимальный бонус|\+50/)
  assert.match(vibeOutcome(1.0), /бонуса нет|равен среднему/)
  assert.equal(clampVibe(1.57), 1.5)
  assert.equal(clampVibe(0.4), 1.0)
})

test('миграция v2 → v3: коэффициент не сжимается повторно', () => {
  // v2 уже хранила ровно эти ступени, поэтому переход сохраняет значения.
  for (const [from, to] of Object.entries({ 1.0: 1.0, 1.1: 1.1, 1.2: 1.2, 1.3: 1.3, 1.4: 1.4, 1.5: 1.5 })) {
    assert.equal(mapV2ToV3(Number(from)), to)
  }
  // Теоретические дробные откатываем к ближайшей допустимой ступени.
  assert.equal(mapV2ToV3(0.3), 1.0)
  assert.equal(mapV2ToV3(2), 1.5)
})

test('миграция записи: значение, итог и метка; средний балл не меняется', () => {
  const { anime: migrated, changed } = migrateAnimeVibe({ ...base, vibe: 1.6 })
  assert.equal(changed, true)
  assert.equal(migrated.vibe, 1.3)
  assert.equal(migrated.vibeScale, 3)
  assert.equal(migrated.avgScore, 8)
  assert.equal(migrated.finalScore, Math.min(8 * 1.3, 10))
  const again = migrateAnimeVibe(migrated)
  assert.equal(again.changed, false)
  assert.equal(again.anime.finalScore, migrated.finalScore)
})

test('реальный бэкап: v1 и v2 записи приводятся к формуле, топ-3 по среднему', { skip: skipRealBackup }, () => {
  const raw = JSON.parse(readFileSync(realBackup, 'utf8'))
  const { valid } = validateBackup(raw)
  assert.ok(valid.every((anime) => scaleOf(anime) === 1))
  // Прогоняем обе стадии: сначала v1 → v2 (как было в прошлой версии), затем v2 → v3.
  const stage2 = valid.map((anime) => ({ ...anime, vibe: mapLegacyVibe(anime.vibe), vibeScale: 2 }))
  const { list, changed } = migrateCollection(stage2)
  assert.equal(changed, 235)
  for (const anime of list) {
    const expected = Math.min(anime.avgScore * anime.vibe, 10)
    assert.ok(Math.abs(anime.finalScore - expected) < 1e-9, anime.title)
    assert.ok(anime.vibe >= 1 && anime.vibe <= 1.5)
  }
  const top = [...list].sort((a, b) => b.avgScore - a.avgScore).slice(0, 3).map((a) => a.title)
  assert.equal(top.length, Math.min(3, list.length))
})

test('прямой импорт старого бэкапа (v1, 235 записей) тоже даёт формулу', { skip: skipRealBackup }, () => {
  const raw = JSON.parse(readFileSync(realBackup, 'utf8'))
  const { valid } = validateBackup(raw)
  const { list, changed } = migrateCollection(valid)
  assert.equal(changed, 235)
  for (const anime of list) {
    assert.ok(anime.vibe >= 1 && anime.vibe <= 1.5)
    assert.equal(anime.vibeScale, 3)
  }
  // Ставки 2.0 снова дают максимальный коэффициент 1.5.
  const maxed = list.filter((anime) => anime.vibe === 1.5)
  assert.ok(maxed.length > 0)
})

test('черновик: старая ставка — формула v3, v2-черновик не сжимается дважды', () => {
  assert.equal(migrateDraftVibe({ title: 'Ч', vibe: '1.8' }).vibe, 1.4)
  assert.equal(migrateDraftVibe({ title: 'Ч', vibe: '2.0' }).vibe, 1.5)
  assert.equal(migrateDraftVibe({ title: 'Ч', vibe: '1.9' }).vibe, 1.4)
  // v2-черновик уже хранит коэффициент: не сжимаем повторно.
  assert.equal(migrateDraftVibe({ title: 'Ч', vibe: 1.2, vibeScale: 2 }).vibe, 1.2)
  const current = { title: 'Ч', vibe: 1.2, vibeScale: 3 }
  assert.equal(migrateDraftVibe(current).vibe, 1.2)
  assert.equal(legacyDraftToForm({ title: 'Ч', vibe: '2.0' }).vibe, 1.5)
  assert.equal(createEmptyDraft().vibe, 1.0)
})

test('сохранение формы: метка v3, итог = min(avg × vibe, 10)', () => {
  const anime = draftToAnime({ ...createEmptyDraft(), title: 'X', vibe: 1.5, story: 10, chars: 10, anim: 10, idea: 10 }, { id: '9' })
  assert.equal(anime.vibeScale, 3)
  assert.equal(anime.finalScore, 10)
  assert.equal(anime.avgScore, 10)
  assert.equal(computeScores({ story: 4, chars: 4, anim: 4, idea: 4, vibe: 1.0 }).finalScore, 4)
  assert.equal(computeScores({ story: 8, chars: 8, anim: 8, idea: 8, vibe: 1.1 }).finalScore, 8.8)
})

test('справочник критериев: формула и шесть ступеней', () => {
  const vibe = CRITERIA_GUIDE.find((entry) => entry.id === 'vibe')
  assert.match(vibe.title, /1\.0–1\.5/)
  assert.deepEqual(vibe.levels.map((level) => level.score), ['1.5', '1.4', '1.3', '1.2', '1.1', '1.0'])
  const formulaEntry = CRITERIA_GUIDE.find((entry) => entry.id === 'formula')
  assert.match(formulaEntry.formula, /\/\/ 2/)
})

test('purge: пустые заметки не затирают сохранённый текст', () => {
  assert.equal(hasNoteContent('<p></p>'), false)
  assert.equal(hasNoteContent('<p><br></p>'), false)
  assert.equal(hasNoteContent('&nbsp;'), false)
  assert.equal(hasNoteContent('<p>Текст</p>'), true)
  assert.equal(hasNoteContent('<p><img src="data:x"></p>'), true)
  assert.equal(keepNotes('<p></p>', '<p>Важное</p>'), '<p>Важное</p>')
  assert.equal(keepNotes('', '<p>Важное</p>'), '<p>Важное</p>')
  assert.equal(keepNotes('<p>Новое</p>', '<p>Важное</p>'), '<p>Новое</p>')
  const saved = draftToAnime(
    { ...createEmptyDraft(), title: 'X', notes: '<p></p>' },
    { id: '1', previous: { ...base, notes: '<p>Важное</p>' } },
  )
  assert.equal(saved.notes, '<p>Важное</p>')
})

test('импорт старого файла с вайбом 2.0: поля на месте, миграция даёт 1.5', () => {
  const raw = [{ ...base, vibe: 2.0, avgScore: 8, finalScore: 12 }]
  const { valid } = validateBackup(raw)
  assert.equal(valid[0].vibe, 2.0)
  assert.equal(valid[0].story, 8)
  assert.equal(valid[0].episodes, 12)
  assert.equal(valid[0].totalMinutes, 288)
  const { anime: migrated } = migrateAnimeVibe(valid[0])
  assert.equal(migrated.vibe, 1.5)
  assert.equal(migrated.finalScore, 10)
})

test('normalizeAnime шкалу не меняет — это решает миграция', () => {
  const fresh = normalizeAnime({ ...base, vibe: 1.2, vibeScale: 3 })
  assert.equal(fresh.vibe, 1.2)
  assert.equal(fresh.vibeScale, 3)
  assert.equal(needsVibeMigration([fresh]), false)
  const legacy = normalizeAnime({ ...base })
  assert.equal(legacy.vibe, 1.6)
  assert.equal(needsVibeMigration([legacy]), true)
  const saved = draftToAnime({ ...createEmptyDraft(), title: 'X', vibe: 1.9 }, {})
  assert.equal(saved.vibe, 1.5)
  assert.equal(saved.vibeScale, 3)
})
