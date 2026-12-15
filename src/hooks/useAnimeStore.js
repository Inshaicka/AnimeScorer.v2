import { useCallback, useEffect, useRef, useState } from 'react'
import { loadAnimes, saveAnimes } from '../services/idb.js'
import { isSeedFlagged, markSeedFlag, readMirror, requestPersistence, restoreIfEmpty, writeMirror } from '../services/persistence.js'
import { normalizeAnime } from '../domain/anime.js'
import { applyTagChanges, applyMetadataChanges } from '../domain/adminTags.js'
import { serializeAnimes } from '../services/backup.js'

const SNAPSHOT_KEY = 'animescorer_pre_vibe_snapshot'

// Страховка перед миграцией шкалы: одна резервная копия исходной базы
// в localStorage (base64-постеры отбрасываем, если не влезает).
function snapshotBeforeMigration(list) {
  try {
    if (localStorage.getItem(SNAPSHOT_KEY)) return
    const payload = JSON.stringify({ ts: Date.now(), animes: JSON.parse(serializeAnimes(list)) })
    localStorage.setItem(SNAPSHOT_KEY, payload)
  } catch {
    try {
      const stripped = list.map((anime) => ({
        ...anime,
        poster: anime.poster?.startsWith('data:') ? '' : anime.poster,
        seasons: (anime.seasons || []).map((season) => ({
          ...season,
          poster: season.poster?.startsWith('data:') ? '' : season.poster,
        })),
      }))
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ ts: Date.now(), animes: stripped }))
    } catch {}
  }
}

export function readPreMigrationSnapshot() {
  try {
    return JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || 'null')
  } catch {
    return null
  }
}

export function useAnimeStore() {
  const [animes, setAnimes] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [restoredFrom, setRestoredFrom] = useState(null)
  const [seeded, setSeeded] = useState(false)
  const listRef = useRef([])

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        await requestPersistence()
        const rows = await loadAnimes()
        // Пустая IndexedDB на file:// — обычное дело после закрытия браузера:
        // сначала поднимаем локальный снимок, и только потом предлагаем импорт.
        // Из встроенного сида восстанавливаемся только в локальном однофайловом
        // билде и в dev — на постоянном домене пустая база должна оставаться пустой.
        const allowSeed = typeof location !== 'undefined' &&
          (location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname))
        // Новое устройство: если в облаке уже лежит база, демо-сид только
        // замусорит её. Поэтому сид поднимаем лишь когда облако пустое
        // (или сервера синхронизации нет вовсе).
        const cloudHasData = !rows.length ? await (async () => {
          try {
            const status = await fetch('/sync/status').then((r) => (r.ok ? r.json() : null))
            if (!status?.signedIn) return false
            const latest = await fetch('/sync/latest').then((r) => (r.ok ? r.json() : null))
            return Boolean(latest?.data?.animes?.length)
          } catch { return false }
        })() : false
        const seedAllowed = allowSeed && !localStorage.getItem('animescorer_seed_declined') && !cloudHasData
        const restored = await restoreIfEmpty(rows, { allowSeed: seedAllowed })
        // Облако непустое, а база пустая — придёт из облака, сид не нужен.
        if (cloudHasData && restored.source === 'seed') {
          restored.list = []
          restored.source = 'empty'
        }
        let list = restored.list
        if (restored.source === 'localStorage' || restored.source === 'seed') {
          list = list.map(normalizeAnime)
          await saveAnimes(list)
        } else {
          list = list.map(normalizeAnime)
        }
        if (!alive) return
        listRef.current = list
        setAnimes(list)
        setRestoredFrom(restored.source)
        // Флаг читаем из localStorage: при обычной перезагрузке база
        // восстанавливается из IndexedDB, и поле restored.seedSync не приходит.
        setSeeded(restored.source === 'seed' || Boolean(restored.seedSync) || isSeedFlagged())
        setStatus('ready')
      } catch (err) {
        if (!alive) return
        setError(err?.message || 'Не удалось открыть базу данных.')
        setStatus('error')
      }
    })()
    return () => { alive = false }
  }, [])

  const commit = useCallback(async (updater) => {
    const previous = listRef.current
    const next = updater(previous)
    listRef.current = next
    setAnimes(next)
    try {
      await saveAnimes(next)
      // Зеркало в localStorage: страховка для file:// и для случая, когда
      // браузер вычистил IndexedDB. Метку seed правка не снимает.
      writeMirror(next)
      setError(null)
    } catch (err) {
      listRef.current = previous
      setAnimes(previous)
      setError(err?.message || 'Не удалось сохранить изменения.')
      throw err
    }
  }, [])

  const upsert = useCallback((anime) => commit((list) => {
    const index = list.findIndex((item) => item.id === anime.id)
    if (index === -1) return [...list, anime]
    const next = [...list]
    next[index] = anime
    return next
  }), [commit])

  const remove = useCallback((id) => commit((list) => list.filter((item) => item.id !== id)), [commit])

  const replaceAll = useCallback((list) => commit(() => list), [commit])

  // Обновляем только теги проверенных записей на актуальной версии коллекции.
  const applyShikimoriTags = useCallback((changes) => commit((list) => applyTagChanges(list, changes)), [commit])
  const applyMetadata = useCallback((changes) => commit((list) => applyMetadataChanges(list, changes)), [commit])

  // Пересчёт шкалы вайба: снимок → запись новой версии. Идёт одним коммитом.
  const migrateVibes = useCallback(async (list) => {
    snapshotBeforeMigration(listRef.current)
    await commit(() => list)
  }, [commit])

  const clear = useCallback(() => commit(() => []), [commit])

  // Импорт из JSON: база пришла от пользователя, значит сид больше не актуален.
  const clearSeed = useCallback(() => {
    markSeedFlag(false)
    setSeeded(false)
  }, [])

  return { animes, status, error, restoredFrom, seeded, upsert, remove, replaceAll, applyShikimoriTags, applyMetadata, clear, clearSeed, migrateVibes, mirror: readMirror() }
}
