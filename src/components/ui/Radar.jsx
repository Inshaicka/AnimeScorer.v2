import { SCORE_KEYS } from '../../domain/scoring.js'

const LABELS = { story: 'Сюжет', chars: 'Персонажи', anim: 'Анимация', idea: 'Идея' }

export function Radar({ anime, size = 76, stroke = 1.5, showLabels = false, className }) {
  const center = size / 2
  const radius = center - (showLabels ? 18 : 6)
  const values = SCORE_KEYS.map((key) => Math.max(0, Math.min(10, Number(anime[key]) || 0)))
  const point = (index, scale) => {
    const angle = (Math.PI * 2 * index) / 4 - Math.PI / 2
    const r = radius * scale
    return [center + Math.cos(angle) * r, center + Math.sin(angle) * r]
  }
  const polygon = values.map((value, index) => point(index, value / 10).join(',')).join(' ')
  const grid = [0.25, 0.5, 0.75, 1].map((scale) =>
    SCORE_KEYS.map((_, index) => point(index, scale).join(',')).join(' '),
  )
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className={className} role="img" aria-label="Профиль по критериям">
      {grid.map((points, index) => (
        <polygon key={index} points={points} fill="none" stroke="currentColor" strokeOpacity={index === 3 ? 0.28 : 0.12} strokeWidth="1" />
      ))}
      {SCORE_KEYS.map((_, index) => {
        const [x, y] = point(index, 1)
        return <line key={index} x1={center} y1={center} x2={x} y2={y} stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />
      })}
      <polygon points={polygon} fill="var(--brand)" fillOpacity="0.28" stroke="var(--brand)" strokeWidth={stroke} strokeLinejoin="round" />
      {values.map((value, index) => {
        const [x, y] = point(index, value / 10)
        return <circle key={index} cx={x} cy={y} r="1.8" fill="var(--brand)" />
      })}
      {showLabels
        ? SCORE_KEYS.map((key, index) => {
            const [x, y] = point(index, 1.24)
            return (
              <text key={key} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="6.5" fill="currentColor" opacity="0.7">
                {LABELS[key]}
              </text>
            )
          })
        : null}
    </svg>
  )
}
