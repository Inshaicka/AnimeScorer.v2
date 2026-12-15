export function PageHead({ eyebrow, title, description, actions, icon: Icon }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-7 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="mb-1.5 flex items-center gap-2">
          {Icon ? <Icon size={14} className="text-brand" /> : null}
          <span className="eyebrow">{eyebrow}</span>
        </div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-[2rem]">{title}</h1>
        {description ? <p className="mt-1.5 hidden max-w-2xl text-[0.86rem] leading-relaxed text-muted sm:block">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}
