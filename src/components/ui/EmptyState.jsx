export function EmptyState({ icon: Icon, title, description, action, className = '' }) {
  return (
    <div className={`card flex flex-col items-center justify-center gap-3 px-6 py-14 text-center ${className}`}>
      {Icon ? (
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand/12 text-brand">
          <Icon size={26} />
        </span>
      ) : null}
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {description ? <p className="max-w-md text-sm leading-relaxed text-muted">{description}</p> : null}
      {action}
    </div>
  )
}
