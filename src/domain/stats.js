import { numeric } from './statsNumbers.js'
import { topArtKey } from './topArt.js'
import { watchTime, totalEpisodes, totalRewatches } from './time.js'

export function buildStats(list) {
  const total = list.length
  let allMinutes = 0
  let baseMinutes = 0
  let episodes = 0
  let rewatches = 0
  let avgSum = 0
  let finalSum = 0
  for (const anime of list) {
    const time = watchTime(anime)
    allMinutes += time.allMinutes
    baseMinutes += time.baseMinutes
    episodes += totalEpisodes(anime)
    rewatches += totalRewatches(anime)
    avgSum += numeric(anime.avgScore)
    finalSum += numeric(anime.finalScore)
  }
  return {
    total,
    episodes,
    episodesEquivalent: Math.round(allMinutes / 20),
    allMinutes,
    baseMinutes,
    rewatches,
    avgAverage: total ? avgSum / total : 0,
    avgFinal: total ? finalSum / total : 0,
  }
}

export function distribution(list, field) {
  const buckets = Array.from({ length: 10 }, (_, index) => ({ score: index + 1, count: 0 }))
  for (const anime of list) {
    const raw = Math.floor(numeric(anime[field]))
    const clamped = Math.min(10, Math.max(1, raw))
    buckets[clamped - 1].count += 1
  }
  return buckets
}

export function genreCounts(list) {
  const counts = new Map()
  for (const anime of list) {
    for (const genre of String(anime.genres || '').split(',')) {
      const name = genre.trim()
      if (name) counts.set(name, (counts.get(name) || 0) + 1)
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'))
    .slice(0, 10)
}

export function topThree(list) {
  return [...list]
    .sort((a, b) => numeric(b.avgScore) - numeric(a.avgScore) || numeric(b.finalScore) - numeric(a.finalScore))
    .slice(0, 3)
}

// В рейтинг попадают только тайтлы с готовым артом и средним баллом строго выше 9.
// Никакого искусственного лимита: новые арты добавятся по мере готовности.
export function illustratedLeaders(list) {
  return [...list]
    .filter((anime) => numeric(anime.avgScore) > 9 && topArtKey(anime))
    .sort((a, b) => numeric(b.avgScore) - numeric(a.avgScore) || numeric(b.finalScore) - numeric(a.finalScore))
}
