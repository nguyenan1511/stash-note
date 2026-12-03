import clsx from "clsx";

/**
 * Shared page layout — the same frame as the project detail page:
 * a one-row glass header (icon · title/subtitle · toolbar · actions) and one glass panel that fills the
 * remaining viewport height and scrolls inside. No centred max-width column, no dead side gutters.
 */
export function PageFrame({
  icon,
  title,
  subtitle,
  toolbar,
  actions,
  children,
  panelClassName,
  bare,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  toolbar?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  panelClassName?: string;
  /** children render their own panel (e.g. the task board) */
  bare?: boolean;
}) {
  return (
    <div className="relative flex flex-col gap-2 px-3 py-2.5 sm:px-4 md:h-[calc(100dvh-61px)] lg:h-dvh lg:p-2.5">
      <header className="glass relative z-20 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-[14px] px-2 py-1.5 md:flex-nowrap">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-fg/[0.05]">{icon}</div>
        <div className="min-w-0 max-w-[300px] flex-1 md:flex-none">
          <h1 className="truncate text-[15px] font-semibold leading-tight tracking-[-0.01em]">{title}</h1>
          {subtitle && <p className="truncate text-[12px] leading-tight text-muted">{subtitle}</p>}
        </div>
        {toolbar && (
          <div className="order-last flex w-full min-w-0 items-center gap-2 md:order-none md:ml-2 md:w-auto md:flex-1 md:border-l md:border-line md:pl-3">{toolbar}</div>
        )}
        {actions && <div className="ml-auto flex shrink-0 items-center gap-1">{actions}</div>}
      </header>
      {bare ? children : <section className={clsx("glass scroll-thin min-h-[60vh] overflow-y-auto rounded-[16px] md:min-h-0 md:flex-1", panelClassName)}>{children}</section>}
    </div>
  );
}

/** Compact search box for PageFrame toolbars. */
export function FrameSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative min-w-0 flex-1 md:max-w-xs">
      <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-faint" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-8 w-full rounded-[8px] bg-fg/[0.06] pl-8 pr-2 text-[16px] outline-none placeholder:text-faint focus:ring-2 focus:ring-fg/15 md:text-[13px]"
      />
    </div>
  );
}
