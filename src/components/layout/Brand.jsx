export function Brand({ compact = false }) {
  return (
    <a href="#/home" className="group flex items-center gap-2.5" aria-label="AnimeScorer — на главную">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-brand-deep text-white shadow-[0_10px_24px_-10px_var(--brand-deep)]">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
          <path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" opacity="0.75" />
        </svg>
      </span>
      {!compact ? (
        <span className="flex flex-col leading-tight">
          <span className="font-display text-[0.98rem] font-extrabold tracking-tight">AnimeScorer</span>
          <span className="text-[0.62rem] font-medium uppercase tracking-[0.18em] text-faint">личный трекер</span>
        </span>
      ) : null}
    </a>
  )
}
