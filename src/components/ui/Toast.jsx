import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { CircleCheck, Info, TriangleAlert, CircleX, X } from 'lucide-react'

const ToastContext = createContext(null)

const TONES = {
  success: { Icon: CircleCheck, color: 'text-mint' },
  info: { Icon: Info, color: 'text-sky' },
  warning: { Icon: TriangleAlert, color: 'text-amber' },
  danger: { Icon: CircleX, color: 'text-rose' },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)

  const dismiss = useCallback((id) => {
    setToasts((list) => list.filter((toast) => toast.id !== id))
  }, [])

  const push = useCallback((message, { tone = 'success', title, duration = 4500 } = {}) => {
    const id = ++idRef.current
    setToasts((list) => [...list.slice(-4), { id, message, tone, title }])
    setTimeout(() => dismiss(id), duration)
    return id
  }, [dismiss])

  const api = useMemo(() => ({
    push,
    success: (message, options) => push(message, { ...options, tone: 'success' }),
    info: (message, options) => push(message, { ...options, tone: 'info' }),
    warning: (message, options) => push(message, { ...options, tone: 'warning' }),
    error: (message, options) => push(message, { ...options, tone: 'danger' }),
  }), [push])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex flex-col items-center gap-2 px-4 pb-24 sm:items-end sm:pb-6 sm:pr-6">
        {toasts.map((toast) => {
          const { Icon, color } = TONES[toast.tone] || TONES.info
          return (
            <div
              key={toast.id}
              role="status"
              className="glass anim-pop pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border p-3.5 shadow-2xl"
            >
              <Icon size={18} className={`mt-0.5 shrink-0 ${color}`} />
              <div className="min-w-0 flex-1">
                {toast.title ? <div className="mb-0.5 text-sm font-semibold">{toast.title}</div> : null}
                <div className={`text-[0.83rem] leading-snug ${toast.title ? 'text-muted' : ''}`}>{toast.message}</div>
              </div>
              <button onClick={() => dismiss(toast.id)} className="rounded-lg p-1 text-faint transition hover:text-ink" aria-label="Закрыть">
                <X size={14} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast должен использоваться внутри ToastProvider')
  return context
}
