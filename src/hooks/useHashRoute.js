import { useEffect, useState } from 'react'

export const ROUTES = ['home', 'list', 'criteria', 'benchmarks', 'stats', 'admin']

function readRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]
  return ROUTES.includes(raw) ? raw : 'home'
}

export function useHashRoute() {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const onChange = () => setRoute(readRoute())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  const navigate = (next) => {
    if (!ROUTES.includes(next)) return
    if (readRoute() === next) return
    window.location.hash = `#/${next}`
  }
  return [route, navigate]
}
