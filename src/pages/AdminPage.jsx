import { useEffect, useRef, useState } from 'react'
import { Database, Download, RefreshCw, StopCircle, Tags } from 'lucide-react'
import { PageHead } from '../components/ui/PageHead.jsx'
import { collectShikimoriTags } from '../services/adminTags.js'
import { exportFilename, serializeAnimes } from '../services/backup.js'

export function AdminPage({ animes, onApply }) {
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const [selected, setSelected] = useState({})
  const [message, setMessage] = useState('')
  const controller = useRef(null)
  useEffect(() => () => controller.current?.abort(), [])

  const backup = () => {
    const url = URL.createObjectURL(new Blob([serializeAnimes(animes)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = exportFilename(); a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const start = async () => {
    const abort = new AbortController(); controller.current = abort
    setRunning(true); setResult(null); setMessage(''); setProgress({ processed: 0, total: animes.length })
    try {
      const data = await collectShikimoriTags(animes, { signal: abort.signal, onProgress: setProgress })
      setResult(data)
      setSelected(Object.fromEntries(data.changes.map((change) => [String(change.id), true])))
    } catch (error) { setMessage(`Не удалось завершить проверку: ${error.message}`) }
    finally { setRunning(false); controller.current = null }
  }
  const apply = async () => {
    const changes = result.changes.filter((item) => selected[String(item.id)])
    if (!changes.length) return
    setRunning(true)
    try {
      await onApply(changes)
      setMessage('Готово. Если данные тайтла изменились после проверки, его обновление пропущено — запустите проверку снова.')
      setResult(null)
    } catch (error) { setMessage(`Не удалось сохранить изменения: ${error.message}`) }
    finally { setRunning(false) }
  }
  return (
    <div className="anim-page">
      <PageHead eyebrow="Коллекция" icon={Database} title="Админ-панель" description="Массовое обновление данных с предварительной проверкой и без потери личных оценок." />
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="font-display text-lg font-bold">Жанры Shikimori</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">Найдём тайтлы по сохранённому ID или точному названию. Данные запишутся отдельно от ваших жанров только после просмотра и подтверждения.</p></div>
          <span className="rounded-full bg-brand/10 px-3 py-1 text-xs text-brand">{animes.length} тайтлов</span>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-faint">Shikimori здесь возвращает жанры, а не расширенные тематические теги. Проверка обращается к сервису по одному тайтлу и может занять несколько минут. Перед обновлением сохраните резервную копию.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-soft" onClick={backup} disabled={running || !animes.length}><Download size={15} /> Экспорт JSON</button>
          {!running ? <button className="btn btn-primary" onClick={start} disabled={!animes.length}><RefreshCw size={15} /> Проверить жанры Shikimori</button>
            : <button className="btn btn-soft" onClick={() => controller.current?.abort()} disabled={!controller.current}><StopCircle size={15} /> Остановить</button>}
        </div>
        {progress && running ? <p className="mt-3 text-sm text-muted" role="status">Проверено {progress.processed} из {progress.total}{progress.title ? ` · ${progress.title}` : ''}</p> : null}
        {message ? <p className="mt-3 text-sm text-muted" role="status">{message}</p> : null}
      </section>
      {result ? <section className="card mt-4 p-4 sm:p-5">
        <h2 className="font-display text-base font-bold">Результаты проверки{result.stopped ? ' · остановлена' : ''}</h2>
        <p className="mt-1 text-sm text-muted">Проверено {result.processed} из {animes.length} · изменений {result.changes.length} · пропущено {result.skipped.length} · ошибок {result.errors.length}</p>
        {result.changes.length ? <>
          <p className="mt-3 text-xs text-faint">Проверьте совпадения; снимите галочку с неподходящих. Существующее поле жанров и остальные данные не меняются.</p>
          <div className="scroll-thin mt-3 max-h-96 space-y-1.5 overflow-auto">
            {result.changes.map((item) => <label key={item.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm">
              <input className="mt-1" type="checkbox" checked={!!selected[String(item.id)]} onChange={(event) => setSelected((prev) => ({ ...prev, [String(item.id)]: event.target.checked }))} />
              <span className="min-w-0"><span className="font-semibold">{item.title}</span><span className="ml-2 text-xs text-faint">Shikimori: {item.matchedTitle} · #{item.shikiId}</span><span className="mt-1 block text-xs leading-relaxed text-muted">{item.tags.join(' · ')}</span></span>
            </label>)}
          </div>
          <button className="btn btn-primary mt-4" disabled={running || !Object.values(selected).some(Boolean)} onClick={apply}><Tags size={15} /> Сохранить выбранные</button>
        </> : <p className="mt-3 text-sm text-faint">Новых изменений нет.</p>}
        {result.skipped.length || result.errors.length ? <details className="mt-4 text-sm text-muted"><summary className="cursor-pointer">Пропущенные и ошибки ({result.skipped.length + result.errors.length})</summary><ul className="mt-2 max-h-48 space-y-1 overflow-auto text-xs">{[...result.skipped, ...result.errors].map((item, i) => <li key={i}>{item.title}: {item.reason}</li>)}</ul></details> : null}
      </section> : null}
      <section className="card mt-4 p-4 sm:p-5">
        <h2 className="font-display text-base font-bold">В следующих этапах</h2>
        <ul className="mt-2 space-y-1 text-sm text-muted"><li>Обновление описаний Shikimori</li><li>Обновление серий и длительности Shikimori</li><li>Отдельные теги AniList</li><li>Комбинирование тегов в эталонах</li></ul>
      </section>
    </div>
  )
}
