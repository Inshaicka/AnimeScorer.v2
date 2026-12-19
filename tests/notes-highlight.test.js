import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'

test('цветовой маркер сохраняется после очистки HTML, повторного открытия и экспорта', async (t) => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' })
  const previous = { window: globalThis.window, document: globalThis.document, navigator: globalThis.navigator, Node: globalThis.Node, HTMLElement: globalThis.HTMLElement, getComputedStyle: globalThis.getComputedStyle }
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, Node: dom.window.Node, HTMLElement: dom.window.HTMLElement, getComputedStyle: dom.window.getComputedStyle })
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
  t.after(() => { dom.window.close(); for (const [key, value] of Object.entries(previous)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true }) })
  const { Editor } = await import('@tiptap/core')
  const { default: StarterKit } = await import('@tiptap/starter-kit')
  const { default: Highlight } = await import('@tiptap/extension-highlight')
  const { sanitizeNote } = await import('../src/lib/html.js')
  const { serializeAnimes, validateBackup } = await import('../src/services/backup.js')
  const options = { element: document.createElement('div'), extensions: [StarterKit, Highlight.configure({ multicolor: true })] }
  const editor = new Editor({ ...options, content: '<p>важный момент</p>' })
  editor.commands.setTextSelection({ from: 1, to: 7 })
  editor.commands.setHighlight({ color: '#fde68a' })
  const html = editor.getHTML()
  assert.match(html, /<mark[^>]*>важный<\/mark>/)
  const safe = sanitizeNote(html)
  assert.match(safe, /<mark[^>]*data-color="#fde68a"/)
  const backup = serializeAnimes([{ id: '1', title: 'Тест', notes: safe, story: 8, chars: 8, anim: 8, idea: 8, vibe: 1 }])
  const imported = validateBackup(JSON.parse(backup)).valid[0]
  const reopened = new Editor({ ...options, element: document.createElement('div'), content: sanitizeNote(imported.notes) })
  assert.match(reopened.getHTML(), /<mark[^>]*data-color="#fde68a"[^>]*>важный<\/mark>/)
  assert.doesNotMatch(sanitizeNote('<p>безопасно<script>alert(1)</script><mark data-color="#fde68a" onclick="evil()">текст</mark></p>'), /script|onclick/)
  editor.destroy(); reopened.destroy()
})
