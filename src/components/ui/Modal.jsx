import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export function Modal({ open, onClose, title, subtitle, icon: Icon, children, footer, size = 'md' }) {
  const panelRef = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement
    const onKey = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.()
      if (event.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll(
          'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
        )
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = setTimeout(() => {
      panelRef.current?.querySelector('[data-autofocus], input, textarea, button')?.focus()
    }, 60)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      clearTimeout(timer)
      if (previous instanceof HTMLElement) previous.focus()
    }
  }, [open])

  if (!open) return null
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' }
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="anim-fade absolute inset-0 bg-black/65 backdrop-blur-md" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        className={`glass anim-pop relative flex max-h-[92dvh] w-full ${widths[size] || widths.md} flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-3xl`}
        style={{ background: 'color-mix(in srgb, var(--surface-strong) 96%, transparent)' }}
      >
        <div className="flex items-start gap-3 border-b border-line p-5">
          {Icon ? (
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand/15 text-brand">
              <Icon size={18} />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold">{title}</h2>
            {subtitle ? <p className="mt-1 text-[0.82rem] leading-snug text-muted">{subtitle}</p> : null}
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-icon shrink-0" aria-label="Закрыть">
            <X size={18} />
          </button>
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer ? <div className="border-t border-line bg-black/10 p-4">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}
