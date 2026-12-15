import { useMemo, useState } from 'react'
import { ArrowRight, Download, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react'
import { Modal } from '../ui/Modal.jsx'
import { migrateCollection } from '../../domain/vibeMigration.js'
import { displayScore } from '../../domain/scoring.js'
import { exportFilename, serializeAnimes } from '../../services/backup.js'
import { downloadFile } from '../../lib/utils.js'
import { VIBE_SCALE_VERSION, coefficientOf, scaleOf } from '../../data/vibe.js'
import { VIBE_TRANSFORM_NOTE } from '../../data/vibeDescriptions.js'

// Наглядно: ставка 1.0–2.0 → коэффициент. Пары 1.0–1.1, 1.6–1.7 и 2.0
// получают половину шага, потому что делим нацело до прибавления 0.5.
const BETS = ['1.0', '1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '2.0']

export function VibeMigrationModal({ open, animes, onConfirm, onSkip }) {
  const [working, setWorking] = useState(false)
  const { list: migrated, changed } = useMemo(() => migrateCollection(animes), [animes])
  const legacyCount = useMemo(() => animes.filter((anime) => scaleOf(anime) !== VIBE_SCALE_VERSION).length, [animes])
  const topPreview = useMemo(
    () => migrated
      .slice()
      .sort((a, b) => Number(b.avgScore) - Number(a.avgScore))
      .slice(0, 3),
    [migrated],
  )
  const finalsChanged = useMemo(() => animes.filter((anime) => {
    if (scaleOf(anime) === VIBE_SCALE_VERSION) return false
    const next = migrated.find((item) => item.id === anime.id)
    return next && Math.abs(Number(next.finalScore) - Number(anime.finalScore)) > 0.0001
  }).length, [animes, migrated])

  const downloadPreview = () => {
    downloadFile(exportFilename(), serializeAnimes(migrated))
  }

  const confirm = async () => {
    setWorking(true)
    try {
      await onConfirm(migrated)
    } finally {
      setWorking(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onSkip}
      title="Новая формула вайба: (ставка × 10) // 2 / 10 + 0.5"
      subtitle="Ставка 1.0–2.0 превращается в коэффициент 1.0–1.5. Это единственный раз — в записях останется метка vibeScale."
      icon={Sparkles}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <button className="btn btn-ghost text-[0.75rem]" onClick={onSkip} disabled={working}>
            Оставить как есть (пока)
          </button>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-soft" onClick={downloadPreview}><Download size={15} /> Скачать превью JSON</button>
            <button className="btn btn-primary" onClick={confirm} disabled={working || !legacyCount}>
              {working ? 'Пересчитываем…' : `Пересчитать ${legacyCount} ${legacyCount === 1 ? 'запись' : legacyCount < 5 ? 'записи' : 'записей'}`}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl border border-line bg-black/[0.12] p-3 light:bg-white/50">
          <div className="mb-2 flex items-center gap-2 text-[0.74rem] font-semibold">
            <ShieldCheck size={14} className="text-mint" /> Формула
          </div>
          <p className="text-[0.72rem] leading-relaxed text-muted">{VIBE_TRANSFORM_NOTE}</p>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {BETS.map((bet) => (
              <div key={bet} className="flex items-center justify-center gap-1 rounded-lg border border-line/60 px-1.5 py-1 text-[0.68rem]">
                <span className="tabular-nums text-faint">{bet}</span>
                <ArrowRight size={10} className="text-faint" />
                <span className="font-display font-bold tabular-nums text-[#f0a94a]">×{coefficientOf(bet).toFixed(1)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="Записей к пересчёту" value={String(legacyCount)} />
          <Stat label="Итог изменится" value={String(finalsChanged)} />
          <Stat label="Топ-3 не меняется" value="по среднему" />
        </div>

        <div>
          <div className="field-label">Топ-3 после пересчёта</div>
          <div className="space-y-1">
            {topPreview.map((anime) => {
              const before = animes.find((item) => item.id === anime.id)
              const beforeFinal = before ? displayScore(before.finalScore) : '—'
              return (
                <div key={anime.id} className="flex items-center gap-2 rounded-lg border border-line bg-black/[0.08] px-2 py-1.5 text-[0.72rem] light:bg-white/50">
                  <span className="min-w-0 flex-1 truncate">{anime.title}</span>
                  <span className="tabular-nums text-faint">×{Number(anime.vibe).toFixed(1)}</span>
                  <span className="w-10 text-right font-display font-bold tabular-nums">{displayScore(anime.avgScore)}</span>
                  <ArrowRight size={10} className="text-faint" />
                  <span className="w-14 text-right font-display font-bold tabular-nums text-brand">{beforeFinal} → {displayScore(anime.finalScore)}</span>
                </div>
              )
            })}
          </div>
        </div>

        <p className="flex items-start gap-1.5 text-[0.68rem] leading-relaxed text-faint">
          <TriangleAlert size={12} className="mt-0.5 shrink-0 text-amber" />
          Коэффициент — личный бонус к среднему баллу: ×1.0 — без бонуса, ×1.5 — +50 % (но итог не выше 10).
          Сохраните превью JSON, если хотите сравнить. Перед пересчётом приложение один раз сделает снимок базы.
        </p>
      </div>
    </Modal>
  )
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-line bg-black/[0.08] px-2.5 py-2 light:bg-white/50">
      <div className="font-display text-base font-extrabold tabular-nums">{value}</div>
      <div className="text-[0.6rem] uppercase tracking-wider text-faint">{label}</div>
    </div>
  )
}
