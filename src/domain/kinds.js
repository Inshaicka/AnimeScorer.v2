export const KIND_LABELS = {
  tv: 'TV-сериал',
  movie: 'Фильм',
  ova: 'OVA',
  ona: 'ONA',
  special: 'Спешл',
  music: 'Клип',
  manga: 'Манга',
  manhwa: 'Манхва',
  manhua: 'Маньхуа',
  novel: 'Ранобэ',
  one_shot: 'Ваншот',
  doujin: 'Додзинси',
}

export const kindLabel = (kind) => KIND_LABELS[kind] || (kind ? String(kind).toUpperCase() : 'Тайтл')
