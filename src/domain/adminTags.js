// У старых записей ID часто есть только в ссылке на постер первого сезона.
export function shikiId(anime) {
  const raw = anime?.shikiId || anime?.seasons?.[0]?.shikiId
  if (/^\d{1,8}$/.test(String(raw || ''))) return String(raw)
  for (const value of [anime?.poster, anime?.seasons?.[0]?.poster]) {
    try {
      const url = new URL(value)
      if (!/^(?:[\w-]+\.)?shikimori\.(?:io|one|org|me)$/i.test(url.hostname)) continue
      const match = url.pathname.match(/^\/(?:uploads\/poster|system)\/animes\/(\d{1,8})(?:\/|\.|$)/i)
      if (match) return match[1]
    } catch { /* локальный постер или пустое значение */ }
  }
  return ''
}

export const shikiIdentity = (anime) => JSON.stringify([shikiId(anime), String(anime?.title || '')])
const normalized = (value) => String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ')

// Без догадок по частичному совпадению: должны совпасть полное имя и только один ID.
export function exactSearchMatch(title, results) {
  const wanted = normalized(title)
  if (!wanted) return null
  const hits = results.filter((item) => item.id && [item.title, item.originalTitle].some((name) => normalized(name) === wanted))
  return hits.length === 1 ? hits[0] : null
}

export function makeTagChange(anime, result) {
  const tags = [...new Set(String(result.genres || '').split(',').map((tag) => tag.trim()).filter(Boolean))]
  if (!tags.length) return null // пустой ответ не должен стирать старые теги
  if (JSON.stringify(anime.shikimoriTags) === JSON.stringify(tags)) return null
  return { id: anime.id, title: anime.title, identity: shikiIdentity(anime), previous: JSON.stringify(anime.shikimoriTags ?? null), tags, shikiId: result.id, matchedTitle: result.title || anime.title }
}

// Используем текущее состояние базы, а не снимок на момент начала сетевой проверки.
export function applyTagChanges(list, changes, timestamp = Date.now()) {
  const byId = new Map(changes.map((change) => [String(change.id), change]))
  return list.map((anime) => {
    const change = byId.get(String(anime.id))
    if (!change || JSON.stringify(anime.shikimoriTags ?? null) !== change.previous ||
        shikiIdentity(anime) !== change.identity) return anime
    return { ...anime, shikimoriTags: change.tags, updatedAt: timestamp }
  })
}
