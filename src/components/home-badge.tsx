/**
 * 1.5.0: home revisions are shown as a number on the hizb, never as a colour.
 * Colour = what the centre has checked; number = days revised at home in the last 30 days.
 */
export function HomeBadge({ days }: { days: number | undefined }) {
  if (!days) return null;
  return (
    <span
      className="pointer-events-none absolute -top-1.5 -end-1.5 z-10 inline-flex size-5 items-center justify-center rounded-full bg-card text-xs leading-none font-bold text-primary shadow ring-1 ring-primary"
      data-testid="home-badge"
      aria-hidden
    >
      {days > 3 ? "3+" : days}
    </span>
  );
}

const SWATCHES = [
  { key: "home.legendEmpty", color: "var(--border)" },
  { key: "advance.started", color: "var(--started)" },
  { key: "advance.acquired", color: "var(--success)" },
  { key: "advance.due", color: "var(--due)" },
  // 1.6.4: a due hizb partly revised within the delay.
  { key: "advance.revisingLegend", color: "linear-gradient(to top, var(--success) 50%, var(--due) 50%)" },
] as const;

export function HomeMapLegend({ t }: { t: (key: string) => string }) {
  return (
    <div className="grid gap-1.5 text-xs text-muted-foreground" data-testid="home-legend">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium text-foreground">{t("home.legendCentre")}</span>
        {SWATCHES.map((swatch) => (
          <span key={swatch.key} className="inline-flex items-center gap-1">
            <span className="inline-block size-3 rounded-sm" style={{ background: swatch.color }} aria-hidden />
            {t(swatch.key)}
          </span>
        ))}
      </p>
      <p className="flex items-center gap-1.5">
        <span className="inline-flex size-5 items-center justify-center rounded-full bg-card text-xs font-bold text-primary ring-1 ring-primary" aria-hidden>
          2
        </span>
        {t("home.legendBadge")}
      </p>
    </div>
  );
}
