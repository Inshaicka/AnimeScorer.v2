// Диагностика бэкапа: сколько записей, сезонов, закладок и «странных» totalMinutes.
import { readFileSync } from 'node:fs'
import { validateBackup } from '../src/services/backup.js'

const file = process.argv[2] || new URL('../anime-scorer_2026-12-07.json', import.meta.url)
const raw = JSON.parse(readFileSync(file, 'utf8'))
const { valid, invalid } = validateBackup(raw)
const seasons = valid.reduce((acc, anime) => acc + anime.seasons.length, 0)
const mismatched = valid.filter((anime) =>
  anime.totalMinutes !== anime.seasons.reduce((acc, s) => acc + s.episodes * s.episodeDuration, 0))
const bookmarks = valid.filter((anime) => anime.bookmark).length
console.log({ file, records: valid.length, invalid, seasons, bookmarks, mismatchedMinutes: mismatched.length })
if (mismatched.length) console.log(mismatched.map((a) => `· ${a.title}: ${a.totalMinutes} сохранено, ${a.seasons.reduce((s, x) => s + x.episodes * x.episodeDuration, 0)} по сезонам`).join('\n'))
