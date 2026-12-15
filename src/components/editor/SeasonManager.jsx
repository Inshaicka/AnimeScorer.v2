import { Layers3, Plus } from 'lucide-react'
import { SeasonEditor } from './SeasonEditor.jsx'
import { MAX_SEASONS } from '../../config.js'
import { pluralize } from '../../lib/utils.js'

export function SeasonManager({ seasons, onChange, onSearch, onUpload, onPreview, onSync, totalMinutes, totalEpisodes }) {
  const update = (index, next) => {
    onChange(seasons.map((season, i) => (i === index ? next : season)))
  }
  const remove = (index) => {
    if (seasons.length <= 1) return
    onChange(
      seasons
        .filter((_, i) => i !== index)
        .map((season, i) => ({ ...season, num: i + 1 })),
    )
  }
  const add = () => {
    if (seasons.length >= MAX_SEASONS) return
    onChange([...seasons, { num: seasons.length + 1, episodes: 0, episodeDuration: 0, rewatchCount: 0, poster: '' }])
  }

  return (
    <div>
      <div className="mb-2.5 flex items-end justify-between gap-2">
        <div>
          <div className="field-label !mb-0">
            <FilmIcon /> Сезоны
          </div>
          <p className="mt-1 text-[0.68rem] text-faint">
            {seasons.length} {pluralize(seasons.length, 'сезон', 'сезона', 'сезонов')} · {totalEpisodes} {pluralize(totalEpisodes, 'серия', 'серии', 'серий')} · {totalMinutes} мин без пересмотров
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onSync}
            className="btn btn-primary !px-2.5 !py-1.5 text-[0.72rem]"
            title="Найти все сезоны тайтла на Shikimori и подставить их сразу"
          >
            <Layers3 size={13} /> Все сезоны
          </button>
          <button
            type="button"
            onClick={add}
            disabled={seasons.length >= MAX_SEASONS}
            className="btn btn-soft !px-2.5 !py-1.5 text-[0.72rem]"
            title={seasons.length >= MAX_SEASONS ? `Максимум ${MAX_SEASONS} сезонов` : 'Добавить сезон'}
          >
            <Plus size={13} /> Сезон
          </button>
        </div>
      </div>
      {/* Сетка реагирует на ширину самого контейнера, а не окна: в узкой
          колонке карточка не пытается уместиться в две колонки. */}
      <div className="grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(340px,1fr))] max-[360px]:[grid-template-columns:1fr]">
        {seasons.map((season, index) => (
          <SeasonEditor
            key={index}
            season={season}
            index={index}
            onChange={update}
            onRemove={remove}
            canRemove={seasons.length > 1}
            onSearch={onSearch}
            onUpload={onUpload}
            onPreview={onPreview}
          />
        ))}
      </div>
    </div>
  )
}

function FilmIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" />
    </svg>
  )
}
