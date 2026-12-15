export const SCORE_KEYS = ['story', 'chars', 'anim', 'idea']

export function computeScores({ story, chars, anim, idea, vibe }) {
  const avgScore = (Number(story) + Number(chars) + Number(anim) + Number(idea)) / 4
  // Вайб — множитель 1.0–1.5: оценку только усиливает, но никогда не выше 10.
  return { avgScore, finalScore: Math.min(avgScore * Number(vibe), 10) }
}

// Ограничение шкалы задано здесь, чтобы старая запись с vibe=1.7 не могла
// протащить итог выше допустимого при обычной правке.
export function finalScoreOf(avgScore, vibe) {
  return Math.min(Number(avgScore) * Number(vibe), 10)
}

export function displayScore(value) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(1) : '—'
}

export function scoreTone(score) {
  const n = Number(score)
  if (!Number.isFinite(n)) return 'muted'
  if (n >= 9.5) return 'gold'
  if (n >= 8) return 'mint'
  if (n >= 6.5) return 'sky'
  if (n >= 5) return 'amber'
  return 'rose'
}
