import { BENCHMARK_CRITERIA, BENCHMARK_GENRES } from '../data/benchmarks.js'

// Жанр в поле «Жанры» — свободный текст, поэтому сопоставление идёт
// по ключевым словам. Ничего не совпало или пусто — «Без жанра».
export function matchGenres(anime) {
  const raw = String(anime.genres || '').toLowerCase()
  if (!raw.trim()) return ['other']
  const matched = BENCHMARK_GENRES
    .filter((genre) => genre.keywords.some((keyword) => raw.includes(keyword)))
    .map((genre) => genre.key)
  return matched.length ? matched : ['other']
}

// Эталоны раскладываются округлением до целого: 9.6 → 10.
export function bucketOf(value) {
  return Math.min(10, Math.max(1, Math.round(Number(value) || 0)))
}

export function benchmarkField(anime, criterion) {
  const meta = BENCHMARK_CRITERIA.find((item) => item.key === criterion) || BENCHMARK_CRITERIA[0]
  return meta.field ? anime[meta.field] : anime.avgScore
}

export function groupBenchmarks(list, criterion) {
  const buckets = Array.from({ length: 10 }, (_, index) => ({ score: 10 - index, items: [] }))
  for (const anime of list) {
    buckets[10 - bucketOf(benchmarkField(anime, criterion))].items.push(anime)
  }
  for (const bucket of buckets) {
    bucket.items.sort((a, b) =>
      Number(benchmarkField(b, criterion)) - Number(benchmarkField(a, criterion)) ||
      String(a.title).localeCompare(String(b.title), 'ru'))
  }
  return buckets
}
