import { Moon, Sun } from 'lucide-react'
import { ROUTES } from '../../config/routes.js'
import { cn } from '../../lib/utils.js'

export function BottomTabs({ route, navigate, theme, toggleTheme }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-2xl sm:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Нижняя навигация"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1.5 pb-1.5 pt-1.5">
        {ROUTES.map((item) => {
          const active = route === item.key
          const Icon = item.icon
          return (
            <button
              key={item.key}
              onClick={() => navigate(item.key)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex flex-1 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[0.62rem] font-semibold transition-colors',
                active ? 'text-ink' : 'text-faint active:text-muted',
              )}
            >
              <span
                className={cn(
                  'relative grid h-8 w-12 place-items-center rounded-lg transition-all duration-300',
                  active ? 'bg-brand/18 text-brand' : '',
                )}
              >
                <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                {active ? <span className="absolute -bottom-1 h-1 w-1 rounded-full bg-brand" /> : null}
              </span>
              {item.short}
            </button>
          )
        })}
        <button
          onClick={toggleTheme}
          className="flex flex-1 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[0.62rem] font-semibold text-faint transition-colors active:text-muted"
          aria-label="Сменить тему"
        >
          <span className="grid h-8 w-12 place-items-center rounded-lg">
            {theme === 'dark' ? <Sun size={18} strokeWidth={1.9} /> : <Moon size={18} strokeWidth={1.9} />}
          </span>
          Тема
        </button>
      </div>
    </nav>
  )
}
