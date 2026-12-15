import { useEffect, useRef, useState } from 'react'
import { Database, Download, RefreshCw, StopCircle, Tags } from 'lucide-react'
import { PageHead } from '../components/ui/PageHead.jsx'
import { collectShikimoriTags, collectMetadata } from '../services/adminTags.js'
import { exportFilename, serializeAnimes } from '../services/backup.js'
import { downloadFile } from '../lib/utils.js'

const ACTIONS = [
  { key: 'shikimori', title: 'Жанры Shikimori', detail: 'Отдельно от ваших жанров. Источник возвращает жанры, не тематические теги.' },
  { key: 'description', title: 'Описания Shikimori', detail: 'Покажем прежнее и новое описание перед заменой.' },
  { key: 'episodes', title: 'Серии и длительность Shikimori', detail: 'Заполняем только пустые поля уже существующих сезонов; ваши числа и пересмотры не заменяем.' },
  { key: 'anilist', title: 'Теги AniList', detail: 'Отдельный набор тематических тегов на английском. Надёжное сопоставление через Shikimori и названия.' },
]

function Preview({ item, mode }) {
  if (mode === 'description') return <div className="mt-2 grid gap-2 text-xs text-muted sm:grid-cols-2"><div><b>Было:</b> {JSON.parse(item.previousFields.synopsis) || 'пусто'}</div><div><b>Станет:</b> {item.patch.synopsis}</div></div>
  if (mode === 'episodes') {
    const old = JSON.parse(item.previousFields.seasons) || []
    return <div className="mt-1 text-xs text-muted">{item.patch.seasons.map((season, i) => {
      const prev = old[i] || {}
      if (JSON.stringify(prev) === JSON.stringify(season)) return null
      return <div key={i}>Сезон {season.num || i + 1}: серии {prev.episodes || '—'} → {season.episodes || '—'} · минут {prev.episodeDuration || '—'} → {season.episodeDuration || '—'}</div>
    })}</div>
  }
  return <span className="mt-1 block text-xs leading-relaxed text-muted">{(item.tags || item.patch?.anilistTags || []).join(' · ')}</span>
}

export function AdminPage({ animes, onApply, onApplyMetadata }) {
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const [mode, setMode] = useState('')
  const [selected, setSelected] = useState({})
  const [message, setMessage] = useState('')
  const controller = useRef(null)
  useEffect(() => () => controller.current?.abort(), [])
  const start = async (action) => {
    const abort = new AbortController(); controller.current = abort
    setMode(action); setRunning(true); setResult(null); setMessage(''); setProgress({ processed: 0, total: animes.length })
    try {
      const options = { signal: abort.signal, onProgress: setProgress }
      const data = action === 'shikimori' ? await collectShikimoriTags(animes, options) : await collectMetadata(animes, action, options)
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
      await (mode === 'shikimori' ? onApply(changes) : onApplyMetadata(changes))
      setMessage('Готово. Если данные тайтла изменились после проверки, его обновление пропущено — запустите проверку снова.')
      setResult(null)
    } catch (error) { setMessage(`Не удалось сохранить изменения: ${error.message}`) }
    finally { setRunning(false) }
  }
  return (
    <div className="anim-page">
      <PageHead eyebrow="Коллекция" icon={Database} title="Админ-панель" description="Массовое обновление данных с предварительной проверкой и без потери личных оценок." />
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-lg font-bold">Обновление коллекции</h2><p className="mt-1 text-sm text-muted">Сначала проверка, затем выбор и сохранение. Данные никуда не записываются автоматически.</p></div>
          <button className="btn btn-soft" onClick={() => downloadFile(exportFilename(), serializeAnimes(animes))} disabled={running || !animes.length}><Download size={15} /> Экспорт JSON</button></div>
        <p className="mt-3 text-xs leading-relaxed text-faint">Перед массовыми изменениями сохраните резервную копию. Запросы выполняются с паузами и могут занять несколько минут. При переходе на другую страницу проверка остановится.</p>
        <div className="mt-4 grid gap-2 md:grid-cols-2">{ACTIONS.map((action) => <div key={action.key} className="rounded-2xl border border-line bg-black/10 p-3 light:bg-white/50"><h3 className="font-display text-sm font-bold">{action.title}</h3><p className="mt-1 min-h-8 text-xs text-muted">{action.detail}</p><button className="btn btn-soft mt-3" disabled={running || !animes.length} onClick={() => start(action.key)}><RefreshCw size={14} /> Проверить</button></div>)}</div>
        {running && controller.current ? <div className="mt-4 flex flex-wrap items-center gap-3"><button className="btn btn-soft" onClick={() => controller.current?.abort()}><StopCircle size={15} /> Остановить</button><span className="text-sm text-muted" role="status">Проверено {progress?.processed || 0} из {progress?.total || 0}{progress?.title ? ` · ${progress.title}` : ''}</span></div> : null}
        {message ? <p className="mt-3 text-sm text-muted" role="status">{message}</p> : null}
      </section>
      {result ? <section className="card mt-4 p-4 sm:p-5">
        <h2 className="font-display text-base font-bold">{ACTIONS.find((action) => action.key === mode)?.title}: результаты{result.stopped ? ' · остановлено' : ''}</h2>
        <p className="mt-1 text-sm text-muted">Проверено {result.processed} из {animes.length} · изменений {result.changes.length} · пропущено {result.skipped.length} · ошибок {result.errors.length}</p>
        {result.changes.length ? <>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-faint"><span>Проверьте совпадения и изменения перед сохранением.</span><button className="text-brand" onClick={() => setSelected(Object.fromEntries(result.changes.map((item) => [String(item.id), true])))}>Выбрать все</button><button className="text-brand" onClick={() => setSelected({})}>Снять все</button></div>
          <div className="scroll-thin mt-3 max-h-[32rem] space-y-1.5 overflow-auto">
            {result.changes.map((item) => <label key={item.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm">
              <input className="mt-1" type="checkbox" checked={!!selected[String(item.id)]} onChange={(event) => setSelected((prev) => ({ ...prev, [String(item.id)]: event.target.checked }))} />
              <div className="min-w-0"><span className="font-semibold">{item.title}</span><span className="ml-2 text-xs text-faint">Shikimori: {item.matchedTitle} · #{item.shikiId}</span><Preview item={item} mode={mode} /></div>
            </label>)}
          </div>
          <button className="btn btn-primary mt-4" disabled={running || !Object.values(selected).some(Boolean)} onClick={apply}><Tags size={15} /> Сохранить выбранные</button>
        </> : <p className="mt-3 text-sm text-faint">Новых изменений нет.</p>}
        {result.skipped.length || result.errors.length ? <details className="mt-4 text-sm text-muted"><summary className="cursor-pointer">Пропущенные и ошибки ({result.skipped.length + result.errors.length})</summary><ul className="mt-2 max-h-48 space-y-1 overflow-auto text-xs">{[...result.skipped, ...result.errors].map((item, i) => <li key={i}>{item.title}: {item.reason}</li>)}</ul></details> : null}
      </section> : null}
    </div>
  )
}
