import { useCallback, useEffect, useRef, useState } from 'react'
import {
  describeSyncStatus,
  fetchLatest,
  fetchStatus,
  isSyncAvailable,
  pullIfNewer,
  pushIfAllowed,
  readLastSync,
  readTombstones,
  startLogin,
  writeLastSync,
  writeTombstones,
  flushNow,
} from '../services/sync.js'
import { addTombstone, latestUpdate } from '../domain/sync.js'

const PUSH_DEBOUNCE = 2500
const PULL_INTERVAL = 60_000

// Автосинхронизация: браузер → локальный сервер → Google Drive.
// Хук получает функции хранилища и сам решает, когда тянуть, а когда толкать.
export function useSync({ animes, replaceAll, status: storeStatus, seed, onSeedCleared }) {
  const [status, setStatus] = useState(null)
  const [state, setState] = useState({ tone: 'muted', text: 'Синхронизация не настроена' })
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [lastAt, setLastAt] = useState(() => readLastSync())
  const [busy, setBusy] = useState(false)
  // true, пока база помечена как демо-сид: в облако она не уходит.
  const [seedBlocked, setSeedBlocked] = useState(Boolean(seed))

  useEffect(() => { setSeedBlocked(Boolean(seed)) }, [seed])
  const pushTimer = useRef(null)
  const pulledOnce = useRef(false)
  const lastPushedUpdate = useRef(0)
  // «Отправить в облако» на устройстве с восстановленной демо-базой: пользователь
  // подтвердил, что эта база — его. Флаг живёт до перезагрузки.
  const forceSeedSend = useRef(false)
  const pendingFlush = useRef(null)
  const available = isSyncAvailable()

  const refreshStatus = useCallback(async () => {
    if (!available) return null
    try {
      const next = await fetchStatus()
      setStatus(next)
      return next
    } catch {
      setStatus({ configured: false, offlineServer: true })
      return null
    }
  }, [available])

  useEffect(() => {
    if (!available) return
    refreshStatus()
    const onOnline = () => {
      setOnline(true)
      // Вернулась сеть — сразу досылаем всё, что накопилось офлайн.
      pendingFlush.current?.()
    }
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [available, refreshStatus])

  // Подпись статуса пересобирается из трёх источников.
  useEffect(() => {
    if (seedBlocked && status?.signedIn) {
      setState({ tone: 'warn', text: 'База из демо — в облако не уходит' })
      return
    }
    setState(describeSyncStatus({ status, online, pending: busy, at: lastAt }))
  }, [status, online, busy, lastAt, seedBlocked])

  // Один раз при старте: если в облаке новее — забираем.
  // Seed в облако не отправляем никогда (см. canPush → seed-over-cloud).
  useEffect(() => {
    if (!available || storeStatus !== 'ready' || pulledOnce.current) return
    pulledOnce.current = true
    ;(async () => {
      const s = await refreshStatus()
      if (!s?.signedIn) return
      // Свежая локальная база побеждает пустое облако: первое устройство
      // заливает свои данные, а не тянет пустоту. Демо-сид не заливаем никогда.
      try {
        const cloud = await fetchLatest()
        if (!cloud?.data?.animes?.length && animes.length && !seed) {
          const sent = await pushIfAllowed(animes, { seed })
          if (sent.ok) {
            lastPushedUpdate.current = latestUpdate(animes)
            setLastAt(readLastSync())
          }
          return
        }
        if (!seed) lastPushedUpdate.current = latestUpdate(animes)
      } catch {}
      try {
        setBusy(true)
        const result = await pullIfNewer(animes, { localUpdatedAt: latestUpdate(animes) })
        if (result.action === 'pull') {
          replaceAll(result.list)
          setLastAt(readLastSync())
        }
        lastPushedUpdate.current = latestUpdate(animes)
      } catch {
        // Нет сети или сервер не поднят — молча ждём следующей попытки.
      } finally {
        setBusy(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, storeStatus])

  // Возврат на вкладку: проверяем, не появилось ли новее в облаке.
  useEffect(() => {
    if (!available) return undefined
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastAt < PULL_INTERVAL) return
      ;(async () => {
        try {
          const result = await pullIfNewer(animes, { localUpdatedAt: latestUpdate(animes) })
          if (result.action === 'pull') {
            replaceAll(result.list)
            setLastAt(readLastSync())
            setState({ tone: 'ok', text: 'Подтянуты изменения из облака' })
          }
        } catch {}
      })()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, animes, lastAt])

  // Любая правка: пишем на сервер (он сходит в Drive через 10 секунд).
  useEffect(() => {
    if (!available || storeStatus !== 'ready') return undefined
    const updated = latestUpdate(animes)
    if (!animes.length) return undefined
    if (updated <= lastPushedUpdate.current) return undefined
    if (seed && !forceSeedSend.current) return undefined
    if (pushTimer.current) clearTimeout(pushTimer.current)
    setBusy(true)
    pushTimer.current = setTimeout(async () => {
      try {
        const result = await pushIfAllowed(animes, { seed: seed && !forceSeedSend.current, force: forceSeedSend.current })
        if (result.ok) {
          lastPushedUpdate.current = updated
          writeLastSync()
          setLastAt(Date.now())
        }
      } catch {
        // Не отправилось — «pending» останется, в следующий раз досылаем.
      } finally {
        setBusy(false)
      }
    }, PUSH_DEBOUNCE)
    return () => {
      if (pushTimer.current) clearTimeout(pushTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animes, available, storeStatus])

  // Досылка после офлайна / неудачной попытки.
  const sendCurrent = useCallback(async () => {
    const updated = latestUpdate(animes)
    if (!animes.length || updated <= lastPushedUpdate.current) return { ok: true, skipped: true }
    if (seed && !forceSeedSend.current) return { ok: false, reason: 'seed-over-cloud' }
    try {
      setBusy(true)
      const result = await pushIfAllowed(animes, { seed: seed && !forceSeedSend.current, force: forceSeedSend.current })
      if (result.ok) {
        lastPushedUpdate.current = updated
        writeLastSync()
        setLastAt(Date.now())
      }
      return result
    } catch (error) {
      return { ok: false, reason: error?.code || 'network' }
    } finally {
      setBusy(false)
    }
  }, [animes, seed])

  useEffect(() => { pendingFlush.current = sendCurrent }, [sendCurrent])

  const login = useCallback(async () => {
    const result = await startLogin()
    if (result?.url) window.location.href = result.url
    return result
  }, [])

  const markDeleted = useCallback((id) => {
    writeTombstones(addTombstone(readTombstones(), id))
  }, [])

  // «Синхронизировать сейчас»: сначала досылаем локальные правки, если они
  // есть, — иначе ручная синхронизация только тянула бы чужое поверх своего.
  const syncNow = useCallback(async () => {
    setBusy(true)
    try {
      const updated = latestUpdate(animes)
      if (animes.length && updated > lastPushedUpdate.current) {
        const sent = await pushIfAllowed(animes, { seed: seed && !forceSeedSend.current, force: forceSeedSend.current })
        if (sent.ok) {
          lastPushedUpdate.current = updated
          writeLastSync()
          setLastAt(Date.now())
        }
        await flushNow().catch(() => null)
      }
      const result = await pullIfNewer(animes, { localUpdatedAt: latestUpdate(animes) })
      if (result.action === 'pull') {
        replaceAll(result.list)
        setLastAt(readLastSync())
      }
      await refreshStatus()
      return result
    } finally {
      setBusy(false)
    }
  }, [animes, refreshStatus, replaceAll, seed])

  // Пользователь явно подтвердил, что база «своя»: импортировал свой JSON
  // или нажал «Отправить в облако». Только после этого демо-база может уехать.
  const confirmSeed = useCallback(async () => {
    forceSeedSend.current = true
    setSeedBlocked(false)
    onSeedCleared?.()
    try {
      const result = await pushIfAllowed(animes, { seed: false, force: true })
      if (result.ok) {
        lastPushedUpdate.current = latestUpdate(animes)
        writeLastSync()
        setLastAt(Date.now())
      }
      return result
    } catch (error) {
      return { ok: false, reason: error?.code || 'network' }
    }
  }, [animes, onSeedCleared])

  return {
    available,
    confirmSeed,
    seedBlocked,
    status,
    state,
    busy,
    tombstones: readTombstones(),
    login,
    logout: async () => { await import('../services/sync.js').then((m) => m.logout()); await refreshStatus() },
    syncNow,
    markDeleted,
    refreshStatus,
  }
}
