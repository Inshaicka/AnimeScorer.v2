// Мини-замена Google: OAuth-токены + Drive API. Нужна для e2e без реального аккаунта.
import http from 'node:http'

const FILES = new Map()
FILES.set('folder', { id: 'folder', name: 'AnimeScorerSync', mimeType: 'application/vnd.google-apps.folder', content: '' })
let counter = 1
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }

// multipart/related: метаданные первой частью, содержимое — второй.
function multipart(body, contentType = '') {
  const boundary = (contentType.match(/boundary=([^;]+)/) || [])[1]
  const parts = boundary
    ? body.split(`--${boundary}`).map((p) => p.replace(/^\r?\n/, '').replace(/\r?\n$/, '')).filter((p) => p && p !== '--')
    : []
  const isData = (p) => p.startsWith('{') || p.startsWith('[')
  const meta = parts.map((p) => { const i = p.indexOf('\r\n\r\n'); return i >= 0 ? p.slice(i + 4) : p }).find(isData) || '{}'
  const payloads = parts.map((p) => { const i = p.indexOf('\r\n\r\n'); return i >= 0 ? p.slice(i + 4) : p }).filter(isData)
  const content = payloads[payloads.length - 1] || '{}'
  let name = 'file'
  try { name = JSON.parse(meta).name || 'file' } catch {}
  return { name, content }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
  let body = ''
  for await (const chunk of req) body += chunk
  const json = (code, data) => { res.writeHead(code, { ...cors, 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)) }

  if (url.pathname === '/token') return json(200, { access_token: 'AT', refresh_token: 'RT', expires_in: 3600 })

  if (url.pathname === '/drive/files' && req.method === 'POST') {
    const { name, content } = multipart(body, req.headers['content-type'] || '')
    const id = 'f' + counter++
    FILES.set(id, { id, name, content })
    console.log('UPLOAD', name, content.length, 'b')
    return json(200, { id, name })
  }
  if (url.pathname.startsWith('/drive/files/') && req.method === 'PATCH') {
    const id = url.pathname.split('/').pop()
    const { content } = multipart(body, req.headers['content-type'] || '')
    if (FILES.has(id)) { FILES.get(id).content = content; console.log('PATCH', FILES.get(id).name, content.length, 'b') }
    return json(200, { id })
  }
  if (url.pathname === '/drive/files') {
    const q = url.searchParams.get('q') || ''
    let files = [...FILES.values()].map((f) => ({ id: f.id, name: f.name, modifiedTime: new Date().toISOString(), createdTime: new Date().toISOString(), mimeType: f.mimeType }))
    if (q.includes('mimeType')) files = files.filter((f) => f.mimeType?.includes('folder'))
    else if (q.includes("name='animescorer-sync.json'")) files = files.filter((f) => f.name === 'animescorer-sync.json')
    else if (q.includes("name contains 'animescorer-'")) files = files.filter((f) => f.name?.startsWith('animescorer-') && f.name.endsWith('.json'))
    return json(200, { files })
  }
  if (url.pathname.startsWith('/upload/drive/files') && req.method === 'POST') {
    const { name, content } = multipart(body, req.headers['content-type'] || '')
    const id = 'u' + counter++
    FILES.set(id, { id, name, content })
    console.log('UPLOAD', name, content.length, 'b')
    return json(200, { id, name })
  }
  if (url.pathname.startsWith('/upload/drive/files/') && req.method === 'PATCH') {
    const id = url.pathname.split('/').pop()
    const { content } = multipart(body, req.headers['content-type'] || '')
    if (FILES.has(id)) { FILES.get(id).content = content; console.log('PATCH', FILES.get(id).name, content.length, 'b') }
    return json(200, { id })
  }
  if (req.method === 'DELETE') { FILES.delete(url.pathname.split('/').pop()); return json(200, {}) }
  if (url.pathname.startsWith('/drive/files/') && url.searchParams.get('alt') === 'media') {
    const f = FILES.get(url.pathname.split('/').pop())
    return f ? json(200, JSON.parse(f.content || '{}')) : json(404, { error: 'nope' })
  }
  if (url.pathname === '/reset') { FILES.clear(); FILES.set('folder', { id: 'folder', name: 'AnimeScorerSync', mimeType: 'application/vnd.google-apps.folder', content: '' }); counter = 1; return json(200, { ok: true }) }
  if (url.pathname === '/cloud') {
    const f = [...FILES.values()].find((x) => x.name === 'animescorer-sync.json')
    res.writeHead(200, { ...cors, 'Content-Type': 'application/json' })
    return res.end(f?.content || '{}')
  }
  if (url.pathname === '/dump') {
    return json(200, [...FILES.values()].map((f) => ({ name: f.name, size: f.content?.length })))
  }
  json(404, {})
}).listen(5300, '0.0.0.0', () => console.log('fake google on 5300'))
