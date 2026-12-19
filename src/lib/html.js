import DOMPurify from 'dompurify'

const NOTE_TAGS = ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'span', 'ul', 'ol', 'li', 'blockquote', 'a', 'h1', 'h2', 'h3', 'mark']
const NOTE_ATTR = ['style', 'href', 'target', 'rel', 'class', 'data-color']

export function sanitizeNote(html) {
  if (!html) return ''
  return DOMPurify.sanitize(String(html), {
    ALLOWED_TAGS: NOTE_TAGS,
    ALLOWED_ATTR: NOTE_ATTR,
    ALLOW_DATA_ATTR: false,
  })
}

export function htmlToText(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}

export function escapeHtml(text = '') {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
