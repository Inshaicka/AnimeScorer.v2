import { Moon, PlugZap, Plus, Sun } from 'lucide-react'
import { Brand } from './Brand.jsx'

export function MobileHeader({ theme, toggleTheme, onNew, showNew = true, onConnection }) {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-line bg-bg/80 px-4 py-2.5 backdrop-blur-xl sm:hidden">
      <Brand />
      <div className="flex items-center gap-1">
        {onConnection ? (
          <button
            onClick={onConnection}
            className="grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-white/5 hover:text-ink"
            aria-label="Подключение к Shikimori"
            title="Подключение к Shikimori"
          >
            <PlugZap size={17} />
          </button>
        ) : null}
        <button
          onClick={toggleTheme}
          className="grid h-9 w-9 place-items-center rounded-xl text-muted transition hover:bg-white/5 hover:text-ink"
          aria-label="Сменить тему"
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        {showNew ? (
          <button onClick={onNew} className="btn btn-primary !rounded-xl !px-3 !py-2 text-[0.78rem]">
            <Plus size={15} />
            Оценить
          </button>
        ) : null}
      </div>
    </header>
  )
}
