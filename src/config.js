// file:// — это локальный однофайловый билд (index.html на рабочем столе):
// прокси-путь там недоступен, поэтому Shikimori сам выключен в интерфейсе.
export const IS_FILE_PROTOCOL = typeof location !== 'undefined' && location.protocol === 'file:'

// В интерфейсе это значит «ещё не настроено»: локальная сборка без Worker'а.
export const FILE_PROXY_PLACEHOLDER = 'local-file-placeholder'

const DEFAULT_PROXY = (
  import.meta.env?.VITE_SHIKI_PROXY_URL?.trim() ||
  (IS_FILE_PROTOCOL ? FILE_PROXY_PLACEHOLDER : '/shiki')
).replace(/\/+$/, '')

// Адрес прокси можно переопределить в интерфейсе (модалка «Подключение»):
// это переживает пересборку и позволяет переключиться с локального Worker'а
// на задеплоенный, не трогая .env.
export const PROXY_OVERRIDE_KEY = 'animescorer_shiki_proxy'

export function readProxyOverride() {
  try {
    const value = localStorage.getItem(PROXY_OVERRIDE_KEY)
    return value ? String(value).trim().replace(/\/+$/, '') : ''
  } catch {
    return ''
  }
}

export function saveProxyOverride(value) {
  try {
    const clean = String(value || '').trim().replace(/\/+$/, '')
    if (clean) localStorage.setItem(PROXY_OVERRIDE_KEY, clean)
    else localStorage.removeItem(PROXY_OVERRIDE_KEY)
    return true
  } catch {
    return false
  }
}

export const SHIKI_PROXY_URL = readProxyOverride() || DEFAULT_PROXY
export const SHIKI_DEFAULT_PROXY = DEFAULT_PROXY
export const SHIKI_CACHE_TTL = 24 * 60 * 60 * 1000
export const PAGE_SIZE = 20
export const DRAFT_KEY = 'animescorer_draft'
export const MAX_SEASONS = 20
export const MAX_POSTER_SIZE = 5 * 1024 * 1024
