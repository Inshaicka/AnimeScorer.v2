import { useState } from 'react'
import { BookOpenText, ChevronDown, Clapperboard, Compass, Lightbulb, Scale, Sparkles, UsersRound } from 'lucide-react'
import { PageHead } from '../components/ui/PageHead.jsx'
import { CRITERIA_GUIDE } from '../data/criteria.js'
import { VIBE_MAP } from '../data/vibe.js'
import { cn } from '../lib/utils.js'

const ICONS = {
  story: BookOpenText,
  chars: UsersRound,
  anim: Clapperboard,
  idea: Lightbulb,
  vibe: Sparkles,
}

const COLORS = {
  story: 'var(--sky)',
  chars: 'var(--mint)',
  anim: 'var(--brand)',
  idea: 'var(--amber)',
  vibe: '#f0a94a',
}

const SUBTITLES = {
  story: 'Каркас, причинность и финал. Оценивается качество конструкции, а не масштаб событий.',
  chars: 'Насколько герои живые: мотивация, противоречия, эволюция и естественность диалогов.',
  anim: 'Визуальный язык: мимика, композиция, свет и решения режиссёра — не бюджет студии.',
  idea: 'Смысловое ядро произведения: что оно утверждает и оставляет ли вопрос после финала.',
  vibe: 'Личный бонус к среднему баллу: ×1.0–×1.5. Выставляется ставкой 1.0–2.0 по формуле round((ставка × 10) // 2 / 10 + 0.5, 1).',
}

function scoreWeight(score) {
  if (score === '10') return 5
  if (score === '8-9') return 4
  if (score === '6-7') return 3
  if (score === '5') return 2
  if (score === '3-4') return 1
  return 0
}

export function CriteriaPage() {
  const [active, setActive] = useState('story')
  const level = active ? CRITERIA_GUIDE.find((entry) => entry.id === active) : CRITERIA_GUIDE[0]
  const formula = CRITERIA_GUIDE.find((entry) => entry.id === 'formula')
  const tabs = CRITERIA_GUIDE.filter((entry) => entry.id !== 'formula')

  return (
    <div className="anim-page">
      <PageHead
        eyebrow="Гайд"
        icon={Compass}
        title="Критерии оценки"
        description="Строгие рамки вместо настроения. Оценивайте исполнение внутри жанра: 10 для комедии и 10 для драмы — разные, но равные по силе достижения."
      />

      <div className="mb-5 overflow-hidden rounded-3xl border border-brand/25 bg-gradient-to-br from-brand/[0.12] via-transparent to-transparent">
        <div className="relative p-4 sm:p-5">
          <div className="flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.16em] text-brand">
            <Scale size={14} /> Главный принцип
          </div>
          <p className="mt-2 max-w-4xl text-[0.86rem] leading-relaxed text-muted">
            Каждый уровень ниже описывает <b className="text-ink">качество исполнения</b>, а не «престижность» жанра.
            Сравнивайте тайтл с лучшими представителями <b className="text-ink">его же жанра</b>, а не со всеми аниме подряд.
            Ориентиры с вашими оценками — на вкладке «Эталоны».
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <div className="card p-2.5">
            {tabs.map((entry) => {
              const Icon = ICONS[entry.id]
              const isActive = active === entry.id
              return (
                <button
                  key={entry.id}
                  onClick={() => setActive(entry.id)}
                  className={cn(
                    'flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition-colors',
                    isActive ? 'bg-white/[0.06] light:bg-white/80' : 'hover:bg-white/[0.03]',
                  )}
                  aria-pressed={isActive}
                >
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${COLORS[entry.id]} 15%, transparent)`, color: COLORS[entry.id] }}>
                    <Icon size={14} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-[0.84rem] font-bold">{entry.title}</span>
                    <span className="mt-0.5 line-clamp-2 block text-[0.66rem] leading-snug text-faint">{SUBTITLES[entry.id]}</span>
                  </span>
                  {isActive ? <ChevronDown size={14} className="ml-auto mt-1 shrink-0 text-faint" /> : null}
                </button>
              )
            })}
          </div>

          <div className="card p-3.5">
            <div className="flex items-center gap-2 font-display text-[0.84rem] font-bold"><Sparkles size={14} className="text-[#f0a94a]" /> Вайб-коэффициент</div>
            <p className="mt-1 text-[0.68rem] leading-relaxed text-faint">{SUBTITLES.vibe}</p>
            <div className="mt-2.5 space-y-1">
              {['1.5', '1.4', '1.3', '1.2', '1.1', '1.0'].map((key) => (
                <div key={key} className="flex items-baseline gap-2 rounded-lg bg-black/15 px-2 py-1 light:bg-white/50">
                  <span className="font-display text-[0.74rem] font-extrabold tabular-nums" style={{ color: COLORS.vibe }}>×{key}</span>
                  <span className="text-[0.66rem] leading-tight text-muted">{VIBE_MAP[key]}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card p-3.5">
            <div className="flex items-center gap-2 font-display text-[0.84rem] font-bold"><Scale size={14} className="text-brand" /> Формула</div>
            <ol className="mt-2 space-y-1 text-[0.7rem] text-muted">
              <li>1. Средний = (Сюжет + Персонажи + Анимация + Идея) / 4</li>
              <li>2. Вайб — коэффициент ×1.0–×1.5</li>
              <li>3. Коэффициент = round((ставка × 10) // 2 / 10 + 0.5, 1)</li>
              <li>4. Максимум — 10</li>
            </ol>
            <p className="mt-2 rounded-lg bg-brand/10 px-2 py-1.5 text-[0.68rem] font-medium text-brand">{formula?.formula}</p>
          </div>
        </aside>

        <section className="card overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
            {(() => { const Icon = ICONS[level.id]; return <span className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${COLORS[level.id]} 15%, transparent)`, color: COLORS[level.id] }}><Icon size={17} /></span> })()}
            <div>
              <h2 className="font-display text-lg font-extrabold">{level.title}</h2>
              <p className="text-[0.72rem] text-faint">{SUBTITLES[level.id]}</p>
            </div>
          </div>
          <div className="divide-y divide-line">
            {level.levels.map((item, index) => {
              const color = COLORS[level.id]
              return (
                <div key={item.score} className="flex gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.02] sm:px-5">
                  <div className="flex w-12 shrink-0 flex-col items-center">
                    <span className="font-display text-xl font-extrabold tabular-nums" style={{ color }}>{item.score}</span>
                    <div className="mt-1 flex gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <span key={i} className="h-1 w-1 rounded-full" style={{ background: i < scoreWeight(item.score) ? color : 'var(--line-strong)' }} />
                      ))}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-[0.86rem] font-bold">{item.name}</h3>
                    <p className="mt-1 text-[0.8rem] leading-relaxed text-muted">{item.text}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
