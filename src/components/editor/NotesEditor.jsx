import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle } from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import { Bold, Eraser, Highlighter, Italic, Type, Underline, StickyNote } from 'lucide-react'
import { sanitizeNote } from '../../lib/html.js'
import { hasNoteContent } from '../../domain/anime.js'
import { cn } from '../../lib/utils.js'

const SIZES = [
  { label: '14', value: '14px' },
  { label: '16', value: '16px' },
  { label: '18', value: '18px' },
  { label: '22', value: '22px' },
  { label: '28', value: '28px' },
]

const HIGHLIGHTS = [
  { label: 'Жёлтый', value: '#fde68a' },
  { label: 'Зелёный', value: '#bbf7d0' },
  { label: 'Голубой', value: '#bae6fd' },
  { label: 'Розовый', value: '#fbcfe8' },
  { label: 'Лиловый', value: '#ddd6fe' },
]

export function NotesEditor({ value, onChange, disabled = false, syncing = false, onClear }) {
  const [tick, setTick] = useState(0)
  const [sizesOpen, setSizesOpen] = useState(false)
  const [colorsOpen, setColorsOpen] = useState(false)
  const wrapRef = useRef(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: false }),
      TextStyle,
      Highlight.configure({ multicolor: true }),
    ],
    content: sanitizeNote(value),
    editable: !disabled,
    editorProps: {
      attributes: { class: 'tiptap', spellcheck: 'true' },
      // Вставка только открытым текстом: форматирование из чужих сайтов не попадает в заметку.
      handlePaste(view, event) {
        const text = event.clipboardData?.getData('text/plain')
        if (typeof text !== 'string' || !text) return false
        event.preventDefault()
        const paragraphs = text.split(/\r\n|\r|\n/).map((line) =>
          line ? { type: 'paragraph', content: [{ type: 'text', text: line }] } : { type: 'paragraph' },
        )
        editor?.commands.insertContent(paragraphs)
        return true
      },
    },
    onUpdate({ editor: instance }) {
      onChange?.(instance.getHTML())
    },
  })

  useEffect(() => {
    if (!editor) return
    const update = () => setTick((n) => n + 1)
    editor.on('selectionUpdate', update)
    editor.on('transaction', update)
    return () => {
      editor.off('selectionUpdate', update)
      editor.off('transaction', update)
    }
  }, [editor])

  // Внешнее значение подставляем раньше, чем пользователь успевает что-то
  // напечатать: при открытии на редактирование (syncing=true) и при смене тайтла.
  // Раньше здесь стояла проверка editor.isFocused — из-за неё клик по кнопке
  // «Редактировать» (редактор уже в фокусе) оставлял пустое поле, и сохранение
  // затирало заметку. Пока пользователь печатает, syncing=false и поле не трогаем.
  useEffect(() => {
    if (!editor) return
    if (!syncing && editor.isFocused) return
    const incoming = sanitizeNote(value)
    if (incoming === editor.getHTML()) return
    if (!incoming && !editor.isEmpty) return // пустым не затираем то, что человек уже начал печатать
    editor.commands.setContent(incoming, { emitUpdate: false })
    if (editor.isEmpty) editor.commands.focus('end')
  }, [value, editor, syncing])

  useEffect(() => {
    if (editor) editor.setEditable(!disabled)
  }, [disabled, editor])

  useEffect(() => {
    if (!sizesOpen && !colorsOpen) return
    const close = (event) => {
      if (!wrapRef.current?.contains(event.target)) {
        setSizesOpen(false)
        setColorsOpen(false)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [sizesOpen, colorsOpen])

  if (!editor) return <div className="card-quiet h-[180px] animate-pulse" />

  const textLength = hasNoteContent(editor.getHTML()) ? editor.getText().trim().length : 0

  // Выделение не сохраняется при клике по кнопке без onMouseDown,
  // поэтому toolbar не даёт кнопкам забрать фокус у редактора.
  const keepSelection = (event) => event.preventDefault()
  const active = (name, attrs) => editor.isActive(name, attrs)
  const applyStyle = (patch) => {
    const current = editor.getAttributes('textStyle')
    editor.chain().focus().setMark('textStyle', { ...current, ...patch }).run()
  }
  const currentSize = editor.getAttributes('textStyle').fontSize || '16px'
  const sizeLabel = SIZES.find((size) => size.value === currentSize)?.label || '16'
  void tick

  const tool = (label, Icon, onClick, isActive, extra = '') => (
    <button
      type="button"
      onMouseDown={keepSelection}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={isActive || undefined}
      className={cn(
        'grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors hover:bg-white/8 hover:text-ink disabled:opacity-40',
        isActive && 'bg-brand/18 text-brand',
        extra,
      )}
    >
      <Icon size={15} />
    </button>
  )

  return (
    <div ref={wrapRef} className="rounded-2xl border border-line bg-bg-soft/60">
      <div className="relative z-10 flex flex-wrap items-center gap-0.5 rounded-t-2xl border-b border-line bg-black/10 px-2 py-1.5">
        {tool('Жирный', Bold, () => editor.chain().focus().toggleBold().run(), active('bold'))}
        {tool('Курсив', Italic, () => editor.chain().focus().toggleItalic().run(), active('italic'))}
        {tool('Подчёркнутый', Underline, () => editor.chain().focus().toggleUnderline().run(), active('underline'))}
        <span className="mx-1 h-5 w-px bg-line" />
        <div className="relative">
          <button
            type="button"
            onMouseDown={keepSelection}
            onClick={() => { setSizesOpen((v) => !v); setColorsOpen(false) }}
            disabled={disabled}
            className={cn('flex h-8 items-center gap-1 rounded-lg px-2 text-[0.72rem] font-semibold text-muted transition-colors hover:bg-white/8 hover:text-ink', sizesOpen && 'bg-brand/18 text-brand')}
            title="Размер шрифта"
          >
            <Type size={14} />
            {sizeLabel}
          </button>
          {sizesOpen ? (
            <div className="anim-pop absolute left-0 top-9 z-20 w-32 rounded-xl border border-line bg-surface-strong p-1 shadow-2xl">
              {SIZES.map((size) => (
                <button
                  key={size.value}
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => { applyStyle({ fontSize: size.value }); setSizesOpen(false) }}
                  className={cn('flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-white/[0.06]', currentSize === size.value && 'text-brand')}
                >
                  <span style={{ fontSize: size.value, lineHeight: 1.2 }}>Текст</span>
                  <span className="text-[0.68rem] text-faint">{size.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="relative">
          <button
            type="button"
            onMouseDown={keepSelection}
            onClick={() => { setColorsOpen((v) => !v); setSizesOpen(false) }}
            disabled={disabled}
            className={cn('flex h-8 items-center gap-1 rounded-lg px-2 text-[0.72rem] font-semibold text-muted transition-colors hover:bg-white/8 hover:text-ink', colorsOpen && 'bg-brand/18 text-brand')}
            title="Выделение цветом"
          >
            <Highlighter size={14} />
            Маркер
          </button>
          {colorsOpen ? (
            <div className="anim-pop absolute left-0 top-9 z-20 flex w-max items-center gap-1.5 rounded-xl border border-line bg-surface-strong p-2 shadow-2xl">
              {HIGHLIGHTS.map((color) => (
                <button
                  key={color.value}
                  type="button"
                  title={color.label}
                  aria-label={`Маркер: ${color.label}`}
                  onMouseDown={keepSelection}
                  onClick={() => { editor.chain().focus().setHighlight({ color: color.value }).run(); setColorsOpen(false) }}
                  className="h-6 w-6 rounded-full border border-black/20 transition hover:scale-110"
                  style={{ background: color.value }}
                />
              ))}
              <button
                type="button"
                title="Убрать маркер"
                onMouseDown={keepSelection}
                onClick={() => { editor.chain().focus().unsetHighlight().run(); setColorsOpen(false) }}
                className="ml-0.5 rounded-lg px-2 py-1 text-[0.68rem] text-muted hover:text-ink"
              >
                Убрать
              </button>
            </div>
          ) : null}
        </div>
        <span className="mx-1 h-5 w-px bg-line" />
        {tool('Очистить форматирование', Eraser, () => editor.chain().focus().unsetAllMarks().unsetHighlight().run(), false)}
        <span className="ml-auto flex items-center gap-1 pr-1 text-[0.64rem] text-faint">
          <StickyNote size={11} />
          Вставка — только текстом
        </span>
      </div>
      <div className="notes-editor relative" onClick={(event) => { if (event.target === event.currentTarget) editor.chain().focus('end').run() }}>
        {editor.isEmpty ? (
          <div className="pointer-events-none absolute left-4 top-3.5 text-sm text-faint">
            Приватные заметки: спойлеры, эмоции, зацепки для пересмотра…
          </div>
        ) : null}
        <EditorContent editor={editor} />
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-line px-2.5 py-1.5">
        <span className="text-[0.62rem] text-faint">
          {textLength ? `${textLength.toLocaleString('ru-RU')} символов` : 'заметка пустая'}
        </span>
        <button
          type="button"
          onMouseDown={keepSelection}
          onClick={() => {
            if (!window.confirm('Удалить текст заметки из формы? После сохранения он исчезнет из записи.')) return
            editor.chain().focus().clearContent(true).run()
            onChange?.('')
            onClear?.()
          }}
          disabled={disabled}
          className="text-[0.62rem] text-faint transition-colors hover:text-rose disabled:opacity-40"
        >
          Очистить заметку
        </button>
      </div>
    </div>
  )
}
