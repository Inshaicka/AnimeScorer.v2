import { exactSearchMatch, makeTagChange, shikiId } from '../domain/adminTags.js'
import { searchShikimori, fetchRelatedSeasons } from './shikimori.js'

const pause = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(new DOMException('Остановлено', 'AbortError'))
  const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve() }, ms)
  const stop = () => { clearTimeout(timer); reject(new DOMException('Остановлено', 'AbortError')) }
  signal?.addEventListener('abort', stop, { once: true })
})

// Результат только в памяти до подтверждения пользователя.
export async function collectShikimoriTags(animes, { signal, onProgress = () => {}, delay = 1000, search = searchShikimori, related = fetchRelatedSeasons } = {}) {
  const changes = [], skipped = [], errors = []
  let processed = 0
  for (const anime of animes) {
    if (signal?.aborted) break
    try {
      let result
      const id = shikiId(anime)
      if (id) result = (await related(id, { signal, fresh: true })).base
      else {
        const candidates = await search(anime.title, { signal, fresh: true })
        result = exactSearchMatch(anime.title, candidates)
        if (!result) skipped.push({ title: anime.title, reason: 'Нет однозначного полного совпадения' })
      }
      if (result) {
        if (!result.genres) skipped.push({ title: anime.title, reason: 'Shikimori не вернул жанры' })
        else {
          const change = makeTagChange(anime, result)
          if (change) changes.push(change)
        }
      }
    } catch (error) {
      if (signal?.aborted) break
      errors.push({ title: anime.title, reason: error.message || 'Ошибка запроса' })
      // Не делаем сотни запросов, если подключение сломано или сервис ограничил доступ.
      if (['rate_limit', 'network', 'timeout', 'origin', 'proxy_unreachable'].includes(error.code)) {
        processed += 1
        onProgress({ processed, total: animes.length, title: anime.title })
        return { changes, skipped, errors, processed, stopped: true }
      }
    }
    processed += 1
    onProgress({ processed, total: animes.length, title: anime.title })
    if (processed < animes.length && delay) {
      try { await pause(delay, signal) } catch { break }
    }
  }
  return { changes, skipped, errors, processed, stopped: !!signal?.aborted }
}

const ANILIST_QUERY = `query ($idMal: Int!) { Media(idMal: $idMal, type: ANIME) { id idMal title { romaji english native } tags { name } } }`

export async function fetchAniList(id, { signal } = {}) {
  let response
  try {
    response = await fetch('https://graphql.anilist.co', {
      method: 'POST', signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: ANILIST_QUERY, variables: { idMal: Number(id) } }),
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw Object.assign(new Error('Не удалось связаться с AniList. Проверьте интернет и доступность сервиса.'), { code: 'network' })
  }
  if (response.status === 429) throw Object.assign(new Error('AniList ограничил частоту запросов. Попробуйте позже.'), { code: 'rate_limit' })
  if (response.status === 404) return null
  if (!response.ok) throw Object.assign(new Error(`AniList: HTTP ${response.status}`), { code: response.status >= 500 ? 'network' : 'anilist' })
  const payload = await response.json()
  if (payload.errors?.length && !payload.data?.Media) {
    if (payload.errors.some((e) => e.status === 404)) return null
    throw new Error(payload.errors[0].message || 'Ошибка AniList')
  }
  return payload.data?.Media || null
}

// Описания, теги AniList и пустые поля сезонов. Все изменения остаются в памяти до подтверждения.
export async function collectMetadata(animes, mode, { signal, onProgress = () => {}, delay = 1200, search = searchShikimori, related = fetchRelatedSeasons, anilist = fetchAniList } = {}) {
  const { makeMetadataChange, matchesAniList } = await import('../domain/adminTags.js')
  const changes = [], skipped = [], errors = []
  let processed = 0
  const throttle = async () => { if (delay) await pause(delay, signal) }
  for (const anime of animes) {
    if (signal?.aborted) break
    try {
      let base
      const id = shikiId(anime)
      if (id) base = (await related(id, { signal, fresh: true })).base
      else {
        const candidates = await search(anime.title, { signal, fresh: true })
        base = exactSearchMatch(anime.title, candidates)
      }
      if (!base?.id) {
        skipped.push({ title: anime.title, reason: 'Нет однозначного совпадения в Shikimori' })
      } else {
        let patch = null
        if (mode === 'description') {
          if (base.description) patch = { synopsis: base.description }
          else skipped.push({ title: anime.title, reason: 'Shikimori не вернул описание' })
        } else if (mode === 'anilist') {
          await throttle()
          const media = await anilist(base.id, { signal })
          // Shikimori ID часто совпадает с MAL ID, но совпадение проверяем по названиям.
          if (!media || Number(media.idMal) !== Number(base.id) || !matchesAniList(base, media)) {
            skipped.push({ title: anime.title, reason: 'Не удалось надёжно сопоставить с AniList' })
          } else {
            const tags = [...new Set((media.tags || []).map((tag) => tag?.name?.trim()).filter(Boolean))]
            if (tags.length) patch = { anilistTags: tags }
            else skipped.push({ title: anime.title, reason: 'AniList не вернул теги' })
          }
        } else if (mode === 'episodes') {
          const seasons = Array.isArray(anime.seasons) ? anime.seasons : []
          const next = []
          for (let i = 0; i < seasons.length; i++) {
            const season = seasons[i]
            const sid = shikiId({ seasons: [season] })
            let data = i === 0 && (!sid || sid === String(base.id)) ? base : null
            if (!data && sid) { await throttle(); data = (await related(sid, { signal, fresh: true })).base }
            // Только пустые значения, пользовательские серии и пересмотры не трогаем.
            next.push(data ? { ...season,
              episodes: Number(season.episodes) > 0 ? season.episodes : (Number(data.episodes) > 0 ? Number(data.episodes) : season.episodes),
              episodeDuration: Number(season.episodeDuration) > 0 ? season.episodeDuration : (Number(data.duration) > 0 ? Number(data.duration) : season.episodeDuration),
            } : season)
          }
          if (seasons.length) patch = { seasons: next }
          else skipped.push({ title: anime.title, reason: 'Нет сохранённых сезонов для обновления' })
        } else throw new Error('Неизвестная операция')
        if (patch) {
          const change = makeMetadataChange(anime, patch, base)
          if (change) changes.push(change)
        }
      }
    } catch (error) {
      if (signal?.aborted) break
      errors.push({ title: anime.title, reason: error.message || 'Ошибка запроса' })
      if (['rate_limit', 'network', 'timeout', 'origin', 'proxy_unreachable'].includes(error.code)) {
        processed += 1; onProgress({ processed, total: animes.length, title: anime.title })
        return { changes, skipped, errors, processed, stopped: true }
      }
    }
    processed += 1
    onProgress({ processed, total: animes.length, title: anime.title })
    if (processed < animes.length && delay) { try { await throttle() } catch { break } }
  }
  return { changes, skipped, errors, processed, stopped: !!signal?.aborted }
}
