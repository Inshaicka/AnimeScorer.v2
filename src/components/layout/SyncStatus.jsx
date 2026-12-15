import { Cloud, CloudOff, CloudUpload, AlertCircle, RefreshCw } from 'lucide-react'

const TONE = {
  ok: { cls: 'text-emerald-300/90', icon: Cloud },
  busy: { cls: 'text-sky-300/90', icon: CloudUpload },
  warn: { cls: 'text-amber-300/90', icon: CloudOff },
  muted: { cls: 'text-white/40', icon: CloudOff },
}

// Индикатор синхронизации: одна строка, без диалогов и лишних кликов.
// Нажатие — «синхронизировать сейчас»; если нужен вход, ведёт на /sync/login.
export function SyncStatus({ sync, compact = false }) {
  if (!sync?.available) return null
  const tone = TONE[sync.state?.tone] || TONE.muted
  const Icon = sync.status && !sync.status.configured ? AlertCircle : tone.icon
  const needsLogin = sync.status?.configured && !sync.status?.signedIn
  // Демо-база: отправка возможна только по явному подтверждению.
  const needsConfirm = sync.seedBlocked && sync.status?.signedIn

  const onClick = () => {
    if (needsLogin) { sync.login(); return }
    if (needsConfirm) { sync.confirmSeed(); return }
    sync.syncNow()
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={needsLogin ? 'Войти в Google Drive' : needsConfirm ? 'Отправить эту базу в облако' : 'Синхронизировать сейчас'}
      aria-label={sync.state?.text}
      className={`inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] transition hover:bg-white/10 ${tone.cls}`}
    >
      {sync.busy ? <RefreshCw size={12} className="animate-spin" /> : <Icon size={12} />}
      <span className={compact ? 'hidden sm:inline' : ''}>{sync.state?.text}</span>
    </button>
  )
}
