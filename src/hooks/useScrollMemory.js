import { useEffect, useRef } from 'react'

// Каждая вкладка помнит свою позицию скролла: list → stats → list
// возвращает пользователя туда же, где он остановился.
export function useScrollMemory(route, { skip = [] } = {}) {
  const store = useRef(new Map())
  const previous = useRef(route)

  useEffect(() => {
    const prev = previous.current
    if (prev === route) return
    store.current.set(prev, window.scrollY || 0)
    previous.current = route
    if (skip.includes(route)) return
    const target = store.current.get(route) || 0
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        window.scrollTo({ top: target, behavior: 'instant' })
      })
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
    }
  }, [route, skip])
}
