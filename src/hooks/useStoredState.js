import { useCallback, useEffect, useRef, useState } from 'react'

function readValue(key, fallback, json) {
  try {
    const raw = localStorage.getItem(key)
    if (raw === null) return fallback
    return json ? JSON.parse(raw) : raw
  } catch {
    return fallback
  }
}

// json: true — объекты и массивы; false — «сырые» строки/числа,
// как их писал старый AnimeScorer (listSortMode, cardSize, listScrollY).
export function useStoredState(key, fallback, { json = true } = {}) {
  const [value, setValue] = useState(() => {
    const initial = readValue(key, fallback, json)
    return typeof fallback === 'number' ? Number(initial) || 0 : initial
  })
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    try {
      localStorage.setItem(key, json ? JSON.stringify(value) : String(value))
    } catch {}
  }, [key, json, value])
  return [value, setValue]
}

export function useStoredNumber(key) {
  const [value, setValue] = useState(() => Number(readValue(key, 0, false)) || 0)
  const set = useCallback((next) => {
    setValue(next)
    try { localStorage.setItem(key, String(next)) } catch {}
  }, [key])
  return [value, set]
}
