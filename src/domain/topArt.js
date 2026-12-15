// Иллюстрации привязаны к тайтлам, а не к месту в рейтинге.
// Старые записи могут не содержать shikiId — для них используем точные названия.
const ARTWORKS = [
  { key: 'monster', ids: ['19'], titles: ['монстр', 'monster'] },
  { key: 'frieren', ids: ['52991'], titles: ['фрирен', 'провожающая в последний путь фрирен', 'фрирен провожающая в последний путь', 'sousou no frieren', 'frieren beyond journeys end'] },
  { key: 'steins', ids: ['9253'], titles: ['врата штейна', 'steins gate'] },
]

const normalizeTitle = (value) => String(value || '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ')

export function topArtKey(anime) {
  if (!anime) return null
  const ids = [anime.shikiId, ...(anime.seasons || []).map((season) => season.shikiId)]
    .filter(Boolean).map(String)
  for (const poster of [anime.poster, ...(anime.seasons || []).map((season) => season.poster)]) {
    const match = typeof poster === 'string' && poster.match(/\/uploads\/poster\/animes\/(\d+)(?:\/|\.|$)/i)
    if (match) ids.push(match[1])
  }
  const byId = ARTWORKS.find((art) => art.ids.some((id) => ids.includes(id)))
  if (byId) return byId.key
  const title = normalizeTitle(anime.title)
  return ARTWORKS.find((art) => art.titles.some((alias) => normalizeTitle(alias) === title))?.key || null
}
