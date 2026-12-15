import { CloudUpload, X } from 'lucide-react'
import { dateStamp } from '../../lib/utils.js'

export function needsBackupReminder(count, lastBackup, dismissedOn) {
  if (count <= 3) return false
  if (dismissedOn === dateStamp()) return false
  if (!lastBackup) return true
  const last = new Date(`${lastBackup}T00:00:00`)
  if (Number.isNaN(last.getTime())) return true
  const days = (Date.now() - last.getTime()) / 86400000
  return days > 7
}

export function BackupReminder({ count, onBackup, onDismiss }) {
  return (
    <div className="anim-pop flex flex-col gap-2 rounded-2xl border border-amber/30 bg-gradient-to-r from-amber/[0.09] to-transparent p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber/15 text-amber"><CloudUpload size={15} /></span>
        <div>
          <p className="text-[0.8rem] font-semibold">Коллекция растёт, а бэкапа не было больше недели</p>
          <p className="text-[0.7rem] text-muted">{count} тайтлов живут только в этом браузере. Сделайте копию на Google Drive.</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button className="btn btn-ghost btn-icon !h-7 !w-7" onClick={onDismiss} aria-label="Скрыть напоминание до завтра"><X size={13} /></button>
        <button className="btn btn-soft !px-2.5 !py-1.5 text-[0.72rem]" onClick={onBackup}><CloudUpload size={13} /> Копия</button>
      </div>
    </div>
  )
}
