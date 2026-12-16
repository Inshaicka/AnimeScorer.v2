// Иллюстрации привязаны к тайтлам, а не к месту в рейтинге.
// Старые записи могут не содержать shikiId — для них используем точные названия.
const ARTWORKS = [
  { key: 'monster', ids: ['19'], titles: ['монстр', 'monster'] },
  { key: 'frieren', ids: ['52991'], titles: ['фрирен', 'провожающая в последний путь фрирен', 'фрирен провожающая в последний путь', 'sousou no frieren', 'frieren beyond journeys end'] },
  { key: 'steins', ids: ['9253'], titles: ['врата штейна', 'steins gate'] },
  { key: 'april', ids: ['23273'], titles: ['твоя апрельская ложь', 'апрельская ложь', 'shigatsu wa kimi no uso', 'your lie in april'] },
  { key: 'evangelion', ids: ['30'], titles: ['евангелион', 'неоновый генезис евангелион', 'neon genesis evangelion', 'shin seiki evangelion'] },
  { key: 'cyberpunk', ids: ['42310'], titles: ['киберпанк бегущие по краю', 'киберпанк', 'cyberpunk edgerunners', 'cyberpunk 2077 edgerunners'] },
  { key: 'geass', ids: ['1575'], titles: ['код гиас', 'код гиасс', 'код гиас восставший лелуш', 'код гиасс восставший лелуш', 'code geass', 'code geass hangyaku no lelouch', 'code geass lelouch of the rebellion'] },
  { key: 'mob', ids: ['32182'], titles: ['моб психо 100', 'моб психо сто', 'mob psycho 100'] },
  { key: 'hunter', ids: ['11061', '136'], titles: ['хантер х хантер', 'хантер х хантер 2011', 'хантер хантер', 'хантер хантер 2011', 'охотник х охотник', 'охотник х охотник 2011', 'охотник охотник', 'охотник охотник 2011', 'hunter x hunter', 'hunter x hunter 2011', 'hunter hunter', 'hunter hunter 2011'] },
  { key: 'silent', ids: ['28851'], titles: ['форма голоса', 'форма твоего голоса', 'koe no katachi', 'a silent voice', 'a silent voice the movie'] },
  // Манга, не присваиваем ей ID аниме; пока работает по точному названию.
  { key: 'firefly', ids: [], titles: ['свадьба светлячков', 'свадьба светлячка', 'hotaru no yomeiri', 'firefly wedding'] },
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
