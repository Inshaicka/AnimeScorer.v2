import { useEffect, useState } from 'react'
import { ExternalLink, Cloud, CloudUpload, LoaderCircle, ShieldCheck, ShieldAlert, CircleCheck, FolderOpen, RefreshCw, LogOut } from 'lucide-react'
import { Modal } from '../ui/Modal.jsx'
import { uploadBackup } from '../../services/drive.js'
import { buildCloudExport, countNotes, exportFilename } from '../../services/backup.js'
import { dateStamp } from '../../lib/utils.js'

const TOKEN_KEY = 'animescorer_drive_token'
const LAST_BACKUP_KEY = 'lastDriveBackup'

export function DriveModal({ open, onClose, animes, onSuccess, onBeforeUpload, sync }) {
  const [token, setToken] = useState('')
  const [remember, setRemember] = useState(false)
  const [includePosters, setIncludePosters] = useState(false)
  const [status, setStatus] = useState('idle')
  const [message, setMessage] = useState(null)
  const [result, setResult] = useState(null)
  const [syncStatus, setSyncStatus] = useState(null)

  useEffect(() => {
    if (!open) return
    try {
      setToken(localStorage.getItem(TOKEN_KEY) || '')
    } catch {}
    setStatus('idle')
    setMessage(null)
    setResult(null)
    sync?.refreshStatus?.().then((next) => setSyncStatus(next)).catch(() => {})
  }, [open, sync])

  // Ручная загрузка остаётся только как аварийный путь: основной способ —
  // автосинхронизация ниже. Playground больше не нужен.
  const backup = async () => {
    const clean = token.trim()
    if (!clean) {
      setMessage({ tone: 'error', text: 'Войдите через кнопку выше — или вставьте Access token, если синхронизация недоступна.' })
      return
    }
    setStatus('loading')
    setMessage(null)
    try {
      await onBeforeUpload?.()
      const filename = exportFilename()
      const json = JSON.stringify(buildCloudExport(animes, { includePosters }), null, 2)
      const file = await uploadBackup({ token: clean, filename, json })
      if (remember) localStorage.setItem(TOKEN_KEY, clean)
      else localStorage.removeItem(TOKEN_KEY)
      localStorage.setItem(LAST_BACKUP_KEY, dateStamp())
      setResult({ ...file, filename })
      setStatus('done')
      onSuccess?.()
    } catch (error) {
      setMessage({ tone: 'error', text: error.message })
      setStatus('error')
    }
  }

  const count = animes.length
  const notesCount = countNotes(animes)
  const size = Math.round(JSON.stringify(buildCloudExport(animes, { includePosters })).length / 1024)
  const signedIn = Boolean(syncStatus?.signedIn)
  const configured = Boolean(syncStatus?.configured)
  const isFileMode = typeof location !== 'undefined' && location.protocol === 'file:'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Google Drive"
      subtitle="Автоматическая синхронизация всей базы — без токенов в браузере."
      icon={Cloud}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[0.66rem] text-faint">{count} тайтлов · заметки синхронизируются</span>
          <button className="btn btn-soft" onClick={onClose}>Закрыть</button>
        </div>
      }
    >
      <div className="space-y-3">
        {isFileMode ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber/30 bg-amber/[0.08] p-2.5 text-[0.72rem] leading-relaxed">
            <ShieldAlert size={14} className="mt-0.5 shrink-0 text-amber" />
            <span>
              Приложение открыто как файл — локальный сервер синхронизации недоступен.
              Запустите <b>AnimeScorer.bat → [2]</b> и откройте <b>http://localhost:5199</b>.
            </span>
          </div>
        ) : null}

        {/* Основной блок: вход раз на устройстве, дальше всё само. */}
        <div className="rounded-2xl border border-line bg-black/10 p-3 light:bg-white/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[0.84rem] font-semibold">Синхронизация с Drive</p>
              <p className="mt-0.5 text-[0.72rem] text-muted">
                {!configured
                  ? 'Впишите GOOGLE_CLIENT_ID в .env и перезапустите сервер (инструкция — в UPDATE.md).'
                  : signedIn
                    ? 'Вход выполнен. Изменения уходят в облако сами.'
                    : 'Один вход на этом устройстве, дальше — автоматически.'}
              </p>
            </div>
            {configured ? (
              signedIn ? (
                <div className="flex items-center gap-1.5">
                  <button className="btn btn-soft !px-2.5 !py-1.5 !text-[0.72rem]" onClick={() => sync?.syncNow?.()}>
                    <RefreshCw size={13} /> Синхронизировать
                  </button>
                  <button className="btn btn-ghost !px-2.5 !py-1.5 !text-[0.72rem]" onClick={async () => { await sync?.logout?.(); setSyncStatus(await sync?.refreshStatus?.() || null) }} title="Отключить это устройство">
                    <LogOut size={13} />
                  </button>
                </div>
              ) : (
                <button className="btn btn-primary !px-3 !py-1.5 !text-[0.78rem]" onClick={() => sync?.login?.()}>
                  <Cloud size={14} /> Войти в Google
                </button>
              )
            ) : null}
          </div>
          <ul className="mt-2 space-y-1 text-[0.7rem] text-muted">
            <li className="flex items-center gap-1.5"><CircleCheck size={11} className="text-mint" /> Уходят все данные: заметки, описания, жанры, постеры</li>
            <li className="flex items-center gap-1.5"><CircleCheck size={11} className="text-mint" /> Отправка через 10 секунд после правки, досылка при запуске</li>
            <li className="flex items-center gap-1.5"><CircleCheck size={11} className="text-mint" /> Merge по id: правки с двух устройств складываются</li>
            <li className="flex items-center gap-1.5"><ShieldCheck size={11} className="text-brand" /> Refresh token — только в файле на этом компьютере</li>
            <li className="flex items-center gap-1.5"><ShieldCheck size={11} className="text-brand" /> Перед заменой базы — копия в backups/</li>
          </ul>
          <p className="mt-2 text-[0.66rem] text-faint">
            В Drive: папка <code className="rounded bg-white/8 px-1">AnimeScorerSync</code> ·{' '}
            <code className="rounded bg-white/8 px-1">animescorer-sync.json</code> + 20 версий.
          </p>
        </div>

        <details className="rounded-2xl border border-line bg-black/[0.06] p-3 light:bg-white/40">
          <summary className="cursor-pointer text-[0.76rem] font-medium text-muted">Аварийный бэкап вручную (OAuth Playground)</summary>
          <div className="mt-2 space-y-2.5">
            <p className="text-[0.7rem] leading-relaxed text-muted">
              Нужен, только если синхронизация не настроена. Откройте OAuth 2.0 Playground, выдайте
              <code className="mx-1 rounded bg-white/8 px-1">https://www.googleapis.com/auth/drive.file</code>,
              обменяйте код на token и вставьте его ниже. Копия без заметок.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a href="https://developers.google.com/oauthplayground/" target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-[0.7rem] font-medium text-brand hover:underline">
                Открыть Playground <ExternalLink size={10} />
              </a>
            </div>
            <label className="block">
              <span className="field-label">Access token</span>
              <textarea
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder="ya29.a0Af…"
                rows={2}
                spellCheck={false}
                className="input resize-none font-mono !text-[0.72rem]"
                autoComplete="off"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[0.72rem] text-muted">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="h-3.5 w-3.5 accent-[var(--brand)]" />
              Запомнить токен (действует ~1 час)
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-[0.72rem]">
              <input type="checkbox" checked={includePosters} onChange={(event) => setIncludePosters(event.target.checked)} className="mt-0.5 h-3.5 w-3.5 accent-[var(--brand)]" />
              <span>Включить base64-постеры <span className="block text-[0.66rem] text-faint">~{size} КБ · заметки не уходят</span></span>
            </label>
            <button className="btn btn-soft !text-[0.76rem]" onClick={backup} disabled={status === 'loading'}>
              {status === 'loading' ? <LoaderCircle size={14} className="animate-spin" /> : <CloudUpload size={14} />}
              {status === 'loading' ? 'Загружаем…' : 'Загрузить копию'}
            </button>
            {message ? (
              <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 p-2.5 text-[0.72rem]">
                <ShieldAlert size={13} className="mt-0.5 shrink-0 text-rose" />
                <span>{message.text}</span>
              </div>
            ) : null}
            {result ? (
              <div className="anim-pop rounded-xl border border-mint/30 bg-mint/[0.07] p-2.5 text-[0.72rem]">
                <div className="flex items-center gap-2 font-semibold text-mint"><CircleCheck size={14} /> Копия загружена</div>
                <p className="mt-1 text-muted">{result.filename} · <FolderOpen size={10} className="inline" /> AnimeScorerBackup</p>
                {result.webViewLink ? (
                  <a href={result.webViewLink} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1 font-medium text-brand hover:underline">
                    Открыть в Drive <ExternalLink size={10} />
                  </a>
                ) : null}
              </div>
            ) : null}
            {notesCount ? <p className="text-[0.64rem] text-faint">В базе {notesCount} заметок — в ручную копию они не попадают.</p> : null}
          </div>
        </details>
      </div>
    </Modal>
  )
}
