import { ChartNoAxesColumn, Compass, Layers, ListVideo, Sparkles, Settings2 } from 'lucide-react'

export const ROUTES = [
  { key: 'home', label: 'Оценить', icon: Sparkles, short: 'Оценка', description: 'Новая оценка и черновик' },
  { key: 'list', label: 'Мой топ', icon: ListVideo, short: 'Топ', description: 'Коллекция и бэкапы' },
  { key: 'criteria', label: 'Критерии', icon: Compass, short: 'Гайд', description: 'Справочник оценки' },
  { key: 'benchmarks', label: 'Эталоны', icon: Layers, short: 'Эталоны', description: 'Ориентиры по жанрам' },
  { key: 'admin', label: 'Админ-панель', icon: Settings2, short: 'Админ', description: 'Обновление данных' },
  { key: 'stats', label: 'Статистика', icon: ChartNoAxesColumn, short: 'Стата', description: 'Цифры коллекции' },
]

export const routeMeta = (key) => ROUTES.find((item) => item.key === key) || ROUTES[0]
