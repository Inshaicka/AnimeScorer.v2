import { useEffect, useState } from 'react'
import { CircleCheck, CircleX, LoaderCircle, PlugZap, RotateCcw, Save, ExternalLink, Terminal } from 'lucide-react'
import { Modal } from '../ui/Modal.jsx'
import { SHIKI_DEFAULT_PROXY, SHIKI_PROXY_URL, readProxyOverride, saveProxyOverride } from '../../config.js'
import { checkShikimoriHealth, clearShikiCache } from '../../services/shikimori.js'

export function ConnectionDialog({ open, onClose, onChanged }) {
  const [value, setValue] = useState('')
  const [status, setStatus] = useState({ state: 'idle' })
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!open) return
    setValue(readProxyOverride() || SHIKI_PROXY_URL)
    setStatus({ state: 'idle' })
    setSaved(false)
  }, [open])

  const test = async () => {
    setStatus({ state: 'checking' })
    setSaved(false)
    const result = await checkShikimoriHealth()
    setStatus({ state: result.ok ? 'ok' : 'fail', result })
  }

  const save = () => {
    const clean = value.trim()
    const isDefault = !clean || clean === SHIKI_DEFAULT_PROXY
    saveProxyOverride(isDefault ? '' : clean)
    setSaved(true)
    onChanged?.()
  }

  const reset = () => {
    saveProxyOverride('')
    setValue(SHIKI_DEFAULT_PROXY)
    setSaved(false)
    setStatus({ state: 'idle' })
    onChanged?.()
  }

  const effective = SHIKI_PROXY_URL

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Подключение к Shikimori"
      subtitle="Здесь видно, где именно рвётся связь: между приложением и Worker'ом или между Worker'ом и Shikimori."
      icon={PlugZap}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button className="btn btn-ghost" onClick={reset}><RotateCcw size={14} /> Адрес по умолчанию</button>
          <button className="btn btn-soft" onClick={test} disabled={status.state === 'checking'}>
            {status.state === 'checking' ? <LoaderCircle size={14} className="animate-spin" /> : <Terminal size={14} />}
            Проверить
          </button>
          <button className="btn btn-primary" onClick={save}><Save size={14} /> Сохранить адрес</button>
        </div>
      }
    >
      <div className="space-y-3">
        <label className="block">
          <span className="field-label">Адрес прокси</span>
          <input
            className="input font-mono !text-[0.78rem]"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="/shiki или https://animescorer-shiki.<account>.workers.dev"
            spellCheck={false}
          />
        </label>
        <p className="text-[0.68rem] leading-relaxed text-faint">
          Сейчас используется: <code className="rounded bg-white/8 px-1">{effective}</code>. Полный адрес Worker'а
          вставляйте без <code className="rounded bg-white/8 px-1">/graphql</code> и <code className="rounded bg-white/8 px-1">/img</code>.
          Адрес хранится в этом браузере и переживает пересборку приложения.
        </p>

        {status.state === 'ok' ? (
          <div className="anim-pop rounded-2xl border border-mint/30 bg-mint/[0.07] p-3">
            <div className="flex items-center gap-2 text-[0.82rem] font-semibold text-mint"><CircleCheck size={15} /> Связь есть</div>
            <p className="mt-1 text-[0.72rem] text-muted">{status.result.message}</p>
            <p className="mt-0.5 text-[0.66rem] text-faint">
              {status.result.host} · ответ за {status.result.ms} мс
            </p>
          </div>
        ) : null}

        {status.state === 'fail' ? (
          <div className="anim-pop rounded-2xl border border-rose/30 bg-rose/[0.08] p-3">
            <div className="flex items-center gap-2 text-[0.82rem] font-semibold text-rose"><CircleX size={15} /> Связи нет</div>
            <p className="mt-1 text-[0.72rem] text-muted">{status.result.message}</p>
            {status.result.hint ? <p className="mt-1 text-[0.68rem] leading-relaxed text-faint">{status.result.hint}</p> : null}
            <ol className="mt-2 space-y-1 rounded-xl bg-black/20 p-2.5 text-[0.68rem] leading-relaxed text-muted">
              <li><b className="text-ink">1.</b> Локально Worker ходит в Shikimori с вашего IP — провайдер может блокировать.</li>
              <li><b className="text-ink">2.</b> <code className="rounded bg-white/8 px-1">npm run build</code>, затем <code className="rounded bg-white/8 px-1">cd worker &amp;&amp; npx wrangler deploy -c wrangler.full.toml</code>.</li>
              <li><b className="text-ink">3.</b> Вставьте полученный адрес в это поле и сохраните.</li>
            </ol>
          </div>
        ) : null}

        {saved ? (
          <p className="text-[0.72rem] text-mint">
            Адрес сохранён. Перезагрузите страницу (F5), чтобы все запросы пошли через него. Постеры, сохранённые с Shikimori, подгрузятся через новый прокси автоматически.
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          <button
            className="btn btn-ghost !px-2 !py-1 text-[0.7rem]"
            onClick={() => { clearShikiCache(); setSaved(false); setStatus({ state: 'idle' }) }}
          >
            Очистить кеш поиска (24 ч)
          </button>
          <a
            className="btn btn-ghost !px-2 !py-1 text-[0.7rem]"
            href="https://developers.cloudflare.com/workers/wrangler/commands/#deploy"
            target="_blank"
            rel="noreferrer noopener"
          >
            Документация Wrangler <ExternalLink size={11} />
          </a>
        </div>
      </div>
    </Modal>
  )
}
