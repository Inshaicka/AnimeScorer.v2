const num = (value) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function seasonBaseMinutes(season) {
  return num(season?.episodes) * num(season?.episodeDuration)
}

// Базовое время (как в старой версии): сумма серий × длительность по сезонам,
// с откатом на сохранённый totalMinutes, если длительности не заполнены.
export function baseMinutes(anime) {
  const seasons = Array.isArray(anime?.seasons) ? anime.seasons : []
  const sum = seasons.reduce((acc, season) => acc + seasonBaseMinutes(season), 0)
  return sum > 0 ? sum : num(anime?.totalMinutes)
}

export function watchTime(anime) {
  const seasons = Array.isArray(anime?.seasons) ? anime.seasons : []
  const base = baseMinutes(anime)
  let extra = 0
  if (seasons.length) {
    extra = seasons.reduce((acc, season) => {
      const minutes = seasonBaseMinutes(season)
      if (minutes > 0) return acc + minutes * num(season.rewatchCount)
      const stored = Number(anime?.totalMinutes) || 0
      return acc + (stored > 0 ? stored * num(season.rewatchCount) : 0)
    }, 0)
  } else if (num(anime?.rewatchCount) > 0) {
    extra = base * num(anime?.rewatchCount)
  }
  const all = base + extra
  return {
    baseMinutes: base,
    allMinutes: all,
    equivalentEpisodes: Math.round(all / 20),
  }
}

export function formatMinutes(minutes) {
  const n = Math.round(Number(minutes) || 0)
  if (n < 60) return `${n} мин`
  const hours = Math.floor(n / 60)
  const rest = n % 60
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`
}

export function totalEpisodes(anime) {
  const seasons = Array.isArray(anime?.seasons) ? anime.seasons : []
  return seasons.length
    ? seasons.reduce((acc, season) => acc + num(season.episodes), 0)
    : num(anime?.episodes)
}

export function totalRewatches(anime) {
  const seasons = Array.isArray(anime?.seasons) ? anime.seasons : []
  return seasons.length
    ? seasons.reduce((acc, season) => acc + num(season.rewatchCount), 0)
    : num(anime?.rewatchCount)
}

export function plural(n, one, few, many) {
  const abs = Math.abs(Math.round(n)) % 100
  const last = abs % 10
  if (abs > 10 && abs < 20) return many
  if (last === 1) return one
  if (last >= 2 && last <= 4) return few
  return many
}
