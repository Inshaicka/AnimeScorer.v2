import { Moon, PlugZap, ShieldCheck, Sun } from 'lucide-react'
import { ROUTES } from '../../config/routes.js'
import { Brand } from './Brand.jsx'
import { cn } from '../../lib/utils.js'
import avatarUrl from '../../assets/avatar.webp?url'
import { displayScore } from '../../domain/scoring.js'

export function Sidebar({ route, navigate, theme, toggleTheme, count, average, onConnection }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-bg-soft/60 px-3.5 py-5 backdrop-blur-xl sm:flex">
      <div className="px-2">
        <Brand />
      </div>

      <nav className="mt-8 flex flex-col gap-1" aria-label="Разделы приложения">
        {ROUTES.map((item) => {
          const active = route === item.key
          const Icon = item.icon
          return (
            <button
              key={item.key}
              onClick={() => navigate(item.key)}
              className={cn(
                'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[0.86rem] font-medium transition-all duration-200',
                active
                  ? 'bg-white/[0.07] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] light:bg-white/80'
                  : 'text-muted hover:bg-white/[0.04] hover:text-ink',
              )}
              aria-current={active ? 'page' : undefined}
            >
              {active ? (
                <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-brand shadow-[0_0_12px_var(--brand)]" />
              ) : null}
              <Icon size={17} className={active ? 'text-brand' : 'text-faint group-hover:text-muted'} />
              <span className="flex-1">{item.label}</span>
              {item.key === 'list' && count > 0 ? (
                <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[0.66rem] font-semibold tabular-nums text-muted light:bg-black/5">
                  {count}
                </span>
              ) : null}
            </button>
          )
        })}
      </nav>

      <div className="mt-6 rounded-2xl border border-line bg-white/[0.03] p-3.5 light:bg-white/60">
        <div className="flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-faint">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint opacity-40" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-mint" />
          </span>
          Коллекция
        </div>
        <div className="mt-2 flex items-end justify-between">
          <div>
            <div className="font-display text-2xl font-extrabold tabular-nums">{count}</div>
            <div className="text-[0.7rem] text-faint">тайтлов в базе</div>
          </div>
          <div className="text-right">
            <div className="font-display text-lg font-bold tabular-nums text-brand">{displayScore(average)}</div>
            <div className="text-[0.68rem] text-faint">средний</div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-1.5 text-[0.66rem] text-faint">
          <span className="flex items-center gap-1.5">
            <ShieldCheck size={12} className="text-mint" />
            Хранится только у вас
          </span>
          <button
            onClick={onConnection}
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.62rem] transition hover:bg-white/6 hover:text-muted"
            title="Подключение к Shikimori"
          >
            <PlugZap size={11} /> Shikimori
          </button>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 rounded-2xl border border-line bg-white/[0.03] p-2 light:bg-white/60">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src={avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover ring-1 ring-line-strong" />
          <div className="min-w-0">
            <div className="truncate text-[0.78rem] font-semibold">Локальный профиль</div>
            <div className="text-[0.64rem] text-faint">IndexedDB · офлайн</div>
          </div>
        </div>
        <button
          onClick={toggleTheme}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-ink"
          aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
          title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </aside>
  )
}
