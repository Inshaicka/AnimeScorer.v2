import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import worker from './worker/index.js'
import { syncPlugin } from './tools/sync-server.mjs'

// В dev и preview запросы /shiki/* обслуживает тот же Worker, который
// разворачивается на Cloudflare. Так локальная проверка совпадает с продом.
function shikiWorker() {
  const handler = async (req, res, next) => {
    if (!req.url?.startsWith('/shiki/')) return next()
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = chunks.length ? Buffer.concat(chunks) : undefined
    const request = new Request(`http://${req.headers.host || 'localhost'}${req.url}`, {
      method: req.method,
      headers: req.headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
    })
    try {
      // Локальный прокси обслуживает только этот dev/preview-сервер,
      // поэтому origin-фильтр Worker'а здесь не нужен.
      const response = await worker.fetch(request, { ALLOWED_ORIGINS: '*' })
      res.statusCode = response.status
      response.headers.forEach((value, key) => res.setHeader(key, value))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch (error) {
      res.statusCode = 502
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: String(error?.message || error) }))
    }
  }
  return {
    name: 'shiki-worker',
    configureServer(server) { server.middlewares.use(handler) },
    configurePreviewServer(server) { server.middlewares.use(handler) },
  }
}

// Однофайловая сборка для локального index.html:
// VITE_LOCAL_FILE=1 npx vite build --outDir dist-local
const isLocalFile = process.env.VITE_LOCAL_FILE === '1'

export default defineConfig({
  plugins: [react(), tailwindcss(), ...(isLocalFile ? [viteSingleFile()] : []), shikiWorker(), ...(isLocalFile ? [] : [syncPlugin()])],
  define: isLocalFile ? { 'import.meta.env.VITE_SHIKI_PROXY_URL': 'undefined' } : {},
  build: isLocalFile
    ? { outDir: 'dist-local', assetsInlineLimit: 100000000, cssCodeSplit: false, target: 'es2020' }
    : {},
  // allowedHosts: dev-сервер открывают и через локальный адрес, и через preview-хост
  // песочницы. Список хостов не трогает file:// сборку и деплой.
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 4173 },
})
