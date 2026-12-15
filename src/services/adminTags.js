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
      if (['rate_limit', 'network', 'timeout', 'origin'].includes(error.code)) {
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
