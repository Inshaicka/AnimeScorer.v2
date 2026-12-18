import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { createServer } from 'vite'
import React, { act } from 'react'

test('ручная копия: ввод токена переживает обновление статуса, в Drive попадает полный JSON', async (t) => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost:5199/' })
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement, localStorage: globalThis.localStorage, fetch: globalThis.fetch, act: globalThis.IS_REACT_ACT_ENVIRONMENT }
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, localStorage: dom.window.localStorage, IS_REACT_ACT_ENVIRONMENT: true })
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent', plugins: [(await import('@vitejs/plugin-react')).default()] })
  const { createRoot } = await import('react-dom/client')
  const root = createRoot(document.getElementById('root'))
  t.after(async () => {
    await act(async () => root.unmount())
    await server.close(); dom.window.close()
    Object.assign(globalThis, { window: previous.window, document: previous.document, HTMLElement: previous.HTMLElement, localStorage: previous.localStorage, fetch: previous.fetch, IS_REACT_ACT_ENVIRONMENT: previous.act })
  })
  const { DriveModal } = await server.ssrLoadModule('/src/components/collection/DriveModal.jsx')
  const animes = [{ id: '1', title: 'Пример', notes: '<p>Личные заметки</p>', synopsis: 'Описание', genres: 'Романтика', shikimoriTags: ['Драма'], anilistTags: ['Time Travel'], poster: 'data:image/png;base64,abc', seasons: [{ poster: 'data:image/png;base64,def' }], extra: 'неизвестное поле' }]
  let requests = []
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options })
    if (url.includes('upload/drive')) return new Response(JSON.stringify({ id: 'file-id' }), { status: 200 })
    return new Response(JSON.stringify({ files: [{ id: 'folder-id' }] }), { status: 200 })
  }
  let refreshCount = 0
  const refreshStatus = async () => { refreshCount++; return { configured: false } }
  const render = async () => act(async () => root.render(React.createElement(DriveModal, { open: true, onClose: () => {}, animes, sync: { refreshStatus } })))
  await render()
  const textarea = document.querySelector('textarea')
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value').set
  await act(async () => { setter.call(textarea, 'test-token'); textarea.dispatchEvent(new dom.window.Event('input', { bubbles: true })) })
  await render()
  assert.equal(textarea.value, 'test-token')
  assert.equal(refreshCount, 1)
  const button = [...document.querySelectorAll('button')].find((node) => node.textContent.includes('Загрузить копию'))
  await act(async () => button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })))
  assert.equal(requests.length, 2)
  assert.match(decodeURIComponent(requests[0].url), /AnimeScorerBackup/)
  assert.equal(requests[1].options.headers.Authorization, 'Bearer test-token')
  assert.ok(requests[1].options.body.includes(JSON.stringify(animes, null, 2)))
  assert.match(document.body.textContent, /Копия загружена/)
})
