import { useEffect, useMemo, useRef, useState } from 'react'
import { ImageOff } from 'lucide-react'
import { posterSrc, isShikiPoster } from '../../domain/anime.js'
import { IS_FILE_PROTOCOL, SHIKI_PROXY_URL, FILE_PROXY_PLACEHOLDER } from '../../config.js'
import { cn } from '../../lib/utils.js'

const HASH_COLORS = ['#4c1d95', '#312e81', '#134e4a', '#7c2d12', '#701a75', '#1e3a8a']
// Сколько раз пробуем загрузить одну обложку, прежде чем показать заглушку.
// При залповой загрузке десятков картинок прокси или Shikimori могут
// ответить 429/5xx на часть запросов — это не повод терять постер.
const MAX_ATTEMPTS = 4

function hashHue(text = '') {
  let hash = 0
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0
  return HASH_COLORS[Math.abs(hash) % HASH_COLORS.length]
}

const withBust = (url, attempt) => {
  if (!url) return ''
  if (!attempt) return url
  return `${url}${url.includes('?') ? '&' : '?'}_r=${attempt}`
}

export function Poster({ src, title = '', alt, className, imgClassName, eager = false }) {
  // Без настроенного прокси ссылки Shikimori в file:// не загрузятся:
  // показываем заглушку сразу, без запроса в пустоту. Но если прокси задан
  // вручную (модалка «Подключение») или приложение открыто на localhost —
  // грузим через него.
  const wantsProxy = !SHIKI_PROXY_URL || SHIKI_PROXY_URL === FILE_PROXY_PLACEHOLDER
  const offlinePoster = IS_FILE_PROTOCOL && wantsProxy &&
    typeof src === 'string' && src.includes('shikimori')

  // Порядок попыток: через прокси, затем напрямую (если браузер дотягивается
  // до Shikimori сам), и так по кругу — с паузой, чтобы не долбить сервер.
  const candidates = useMemo(() => {
    if (!src) return []
    if (offlinePoster) return []
    const proxied = posterSrc(src)
    const list = []
    if (proxied) list.push(proxied)
    if (proxied && proxied !== src && isShikiPoster(src)) list.push(src)
    if (!list.length) return []
    return Array.from({ length: MAX_ATTEMPTS }, (_, i) => list[i % list.length])
  }, [src, offlinePoster])

  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(src ? 'loading' : 'empty')
  const retryTimer = useRef(null)
  const rootRef = useRef(null)
  const [visible, setVisible] = useState(eager)

  useEffect(() => () => clearTimeout(retryTimer.current), [])

  useEffect(() => {
    setAttempt(0)
    setState(candidates.length ? 'loading' : src ? 'empty' : 'empty')
  }, [src, candidates.length])

  // Подгружаем только то, что рядом с экраном: при 235 карточках иначе
  // уходит 235 параллельных запросов, и часть из них отваливается.
  useEffect(() => {
    if (visible || !rootRef.current) return undefined
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return undefined
    }
    const node = rootRef.current
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '600px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [visible])

  const url = visible && candidates.length ? withBust(candidates[Math.min(attempt, candidates.length - 1)], attempt) : ''
  const showImage = Boolean(url) && state !== 'error'
  const showFallback = state === 'error' || !url

  return (
    <div
      ref={rootRef}
      className={cn('relative overflow-hidden bg-surface-strong', className)}
      style={{ background: showFallback ? hashHue(title) : undefined }}
    >
      {showImage ? (
        <img
          key={`${url}`}
          src={url}
          alt={alt || title || 'Постер'}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className={cn('media-fade h-full w-full object-cover', imgClassName)}
          onLoad={() => setState('ready')}
          onError={() => {
            if (attempt + 1 < candidates.length) {
              clearTimeout(retryTimer.current)
              retryTimer.current = setTimeout(() => setAttempt((value) => value + 1), 400 * (attempt + 1))
            } else {
              setState('error')
            }
          }}
        />
      ) : null}
      {showImage && state === 'loading' ? <div className="skeleton absolute inset-0" /> : null}
      {showFallback ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
          <ImageOff size={22} className="text-white/50" />
          <span className="line-clamp-3 text-[0.72rem] font-semibold leading-tight text-white/80">{title}</span>
          {offlinePoster ? (
            <span className="mt-0.5 rounded bg-black/30 px-1.5 py-0.5 text-[0.55rem] font-medium leading-tight text-white/55">
              постер появится с сервером
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
