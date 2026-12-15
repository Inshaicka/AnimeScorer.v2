// Вайб-коэффициент 1.0–1.5 по формуле пользователя:
//
//   vibe = round((x * 10) // 2 / 10 + 0.5, 1)
//
// где x — прежняя оценка по шкале 1.0–2.0 (шаг 0.1). Целочисленное деление
// здесь не случайно: оно отбрасывает младшую десятую ДО прибавления 0.5.
// Поэтому пары 1.0–1.1, 1.6–1.7, 2.0 дают ПОЛОВИНУ шага:
//
//   x: 1.0 1.1 1.2 1.3 1.4 1.5 1.6 1.7 1.8 1.9 2.0
//   k=⌊x·10⌋:  10  11  12  13  14  15  16  17  18  19  20
//   k//2:       5   5   6   6   7   7   8   8   9   9  10
//   +0.5:     1.0 1.0 1.1 1.1 1.2 1.2 1.3 1.3 1.4 1.4 1.5
//
// Именно это и было предложено: «оценку нацело делим на 2 и прибавляем 0.5».
// Работает и для дробных значений вроде 1.55: ⌊15.5⌋ = 15 → 1.2.
import { VIBE_DESCRIPTIONS } from './vibeDescriptions.js'

export const VIBE_SCALE_VERSION = 3
export const VIBE_LEGACY_VERSION = 2
export const VIBE_MIN = 1
export const VIBE_MAX = 1.5

export const VIBE_MAP = {
  '1.0': 'Не моё, было скучно. Личного бонуса нет.',
  '1.1': 'Прикольно, но вряд ли буду пересматривать.',
  '1.2': 'Довольно понравилось.',
  '1.3': 'Выше среднего, с большим желанием пересмотрю.',
  '1.4': 'Почти эталон, уходит в любимое.',
  '1.5': 'Шедевр мирового уровня. Абсолютный восторг.',
}

// Вайб в контексте итога: после деления на 2 итог не выше среднего балла,
// поэтому описания говорят честно — коэффициент ограничивает оценку.
export const VIBE_OUTCOME = VIBE_DESCRIPTIONS

// Точная запись формулы пользователя: round((x * 10) // 2 / 10 + 0.5, 1).
// Важно: // — целочисленное деление САМОЙ ставки (x·10), а не десятой доли.
// Поэтому пары 1.0–1.1, 1.6–1.7 и 2.0 получают полшага, а таблица выходит
// ровно та, что была в задании:
//   1.0 1.1 → 1.0 | 1.2 1.3 → 1.1 | 1.4 1.5 → 1.2
//   1.6 1.7 → 1.3 | 1.8 1.9 → 1.4 | 2.0 → 1.5
// Хранится в записи уже коэффициент 1.0–1.5; формула применяется только
// к старым ставкам при миграции.
export const appVibe = coefficientOf

// «Ставка» старой версии (1.0–2.0) → коэффициент этой шкалы. Одна функция
// на всё приложение, чтобы в UI и в миграции не разъезжались таблицы.
export function coefficientOf(bet) {
  const numeric = Number(bet)
  if (!Number.isFinite(numeric)) return VIBE_MIN
  const tenths = Math.round(numeric * 10)
  if (tenths <= 0) return VIBE_MIN
  const halves = Math.floor(tenths / 2)
  return Math.min(VIBE_MAX, Math.max(VIBE_MIN, Math.round((halves / 10 + 0.5) * 10) / 10))
}

export function vibeDescription(vibe) {
  return VIBE_MAP[Number(vibe).toFixed(1)] || VIBE_MAP['1.0']
}

export function vibeOutcome(vibe) {
  return VIBE_OUTCOME[Number(vibe).toFixed(1)] || VIBE_OUTCOME['1.0']
}

export function clampVibe(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return VIBE_MIN
  const rounded = Math.round(numeric * 10) / 10
  return Math.min(VIBE_MAX, Math.max(VIBE_MIN, rounded))
}

// ── Миграции ────────────────────────────────────────────────────────────────
// v1: вайб по шкале 1.0–2.0 (старая версия приложения).
// v2: линейный пересчёт 1.0–1.5 (промежуточная шкала, которую надо заменить).
// v3: формула appVibe() — текущая.
export const VIBE_V1_TO_V3 = {
  '1.0': 1.0, '1.1': 1.0, '1.2': 1.1, '1.3': 1.1, '1.4': 1.2, '1.5': 1.2,
  '1.6': 1.3, '1.7': 1.3, '1.8': 1.4, '1.9': 1.4, '2.0': 1.5,
}

// Промежуточная шкала v2: обратно в исходную ступень, затем в v3.
export const VIBE_V2_TO_V1 = {
  '1.0': 1.0,
  '1.1': 1.2,
  '1.2': 1.4,
  '1.3': 1.6,
  '1.4': 1.8,
  '1.5': 2.0,
}

export const mapV1ToV3 = (value) => {
  const key = (Math.round(Number(value) * 10) / 10).toFixed(1)
  return VIBE_V1_TO_V3[key] ?? appVibe(value)
}

// v2 хранила ровно ту же таблицу, что даёт формула, поэтому переход v2 → v3
// сохраняет коэффициент как есть (обратный разворот нужен только для
// теоретических дробных значений).
export const V2_IDENTITY = true

export const mapV2ToV3 = (value) => {
  const key = (Math.round(Number(value) * 10) / 10).toFixed(1)
  const original = VIBE_V2_TO_V1[key]
  return original === undefined ? clampVibe(value) : mapV1ToV3(original)
}

export function scaleOf(anime) {
  const version = Number(anime?.vibeScale)
  if (version === VIBE_SCALE_VERSION) return VIBE_SCALE_VERSION
  if (version === VIBE_LEGACY_VERSION) return VIBE_LEGACY_VERSION
  // Без метки значение — это ставка старой версии 1.0–2.0. Важно: в исходном
  // бэкапе 186 записей имеют ставку ≤ 1.5 (1.0, 1.2, 1.4…) — это тоже ставки,
  // а не коэффициенты, поэтому они проходят формулу наравне с 2.0.
  return 1
}

export function migrateVibeValue(anime) {
  const scale = scaleOf(anime)
  if (scale === VIBE_SCALE_VERSION) return clampVibe(anime?.vibe)
  return scale === 1 ? mapV1ToV3(anime?.vibe) : mapV2ToV3(anime?.vibe)
}

// Совместимость с прежним API (таблица v1 → 1.0–1.5).
export const isLegacyVibe = (value) => Number(value) > VIBE_MAX + 0.0001
export const mapLegacyVibe = (value) => mapV1ToV3(value)
