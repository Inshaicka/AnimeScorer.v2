export const cn = (...parts) => parts.filter(Boolean).join(' ')

export function dateStamp(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatDate(timestamp, { withTime = false } = {}) {
  const date = new Date(Number(timestamp))
  if (!Number.isFinite(date.getTime()) || !Number(timestamp)) return '—'
  const base = new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit', month: 'short', year: 'numeric',
  }).format(date)
  if (!withTime) return base
  return `${base}, ${new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(date)}`
}

export function downloadFile(filename, content, type = 'application/json') {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function readFileAsDataURL(file, limit) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('Файл не выбран.'))
    if (!file.type.startsWith('image/')) return reject(new Error('Нужно выбрать изображение.'))
    if (file.size > limit) {
      return reject(new Error(`Файл больше ${Math.round(limit / 1024 / 1024)} МБ.`))
    }
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'))
    reader.readAsDataURL(file)
  })
}

export function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'))
    reader.readAsText(file, 'utf-8')
  })
}

export function debounce(fn, delay) {
  let timer = null
  const wrapped = (...args) => {
    clearTimeout(timer)
    timer = setTimeout(() => fn(...args), delay)
  }
  wrapped.cancel = () => clearTimeout(timer)
  return wrapped
}

export function pluralize(n, one, few, many) {
  const abs = Math.abs(Math.round(n)) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return many
  if (last === 1) return one
  if (last >= 2 && last <= 4) return few
  return many
}
