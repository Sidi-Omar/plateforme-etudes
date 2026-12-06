import Link from "next/link";

/** 1.2.3: EduTrack card (accueil v5): tinted card, white icon tile, coloured figure above its label. */
const TONES = {
  blue: { bg: "var(--accent)", ink: "var(--accent-foreground)" },
  teal: { bg: "var(--success-soft)", ink: "var(--success)" },
  green: { bg: "var(--excellent-soft)", ink: "var(--excellent)" },
  orange: { bg: "var(--warning-soft)", ink: "var(--warning)" },
  red: { bg: "var(--danger-soft)", ink: "var(--danger)" },
} as const;
type Tone = keyof typeof TONES;

const ICON_PATHS = {
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  people: <><circle cx="9" cy="8" r="3" /><circle cx="17" cy="9" r="2.5" /><path d="M3 20c0-3.5 3-6 6-6s6 2.5 6 6M15 20c0-2.5 1.5-4.5 3.5-4.5S22 17.5 22 20" /></>,
  book: <path d="M4 5c3-1.5 5.5-1.5 8 0v15c-2.5-1.5-5-1.5-8 0zM20 5c-3-1.5-5.5-1.5-8 0v15c2.5-1.5 5-1.5 8 0z" />,
  bars: <path d="M6 20V13M12 20V8M18 20V4" />,
  wallet: <><rect x="2" y="6" width="20" height="13" rx="2" /><path d="M2 10h20M6 15h4" /></>,
  building: <path d="M3 21h18M5 21V9l7-5 7 5v12M10 21v-5h4v5" />,
} as const;
type IconName = keyof typeof ICON_PATHS;

export function StatCard({
  label,
  value,
  href,
  testId,
  plain = false,
  tone = "blue",
  icon = "calendar",
  detail,
  alert,
}: {
  label: string;
  value: string;
  /** 1.2.4a: a second figure under the label (the merged presence card shows the count of presences here). */
  detail?: string;
  /** 1.6.3: a warning under the figure (e.g. sessions to complete); only shown when there is one. */
  alert?: string;
  href?: string;
  testId?: string;
  /** 1.2.2a: a plain link (full page load), so a tap always opens the page even while the client router is busy. */
  plain?: boolean;
  tone?: Tone;
  icon?: IconName;
}) {
  const colors = TONES[tone];
  const body = (
    <div
      className={`flex h-full min-w-0 items-center gap-2.5 rounded-2xl p-3 max-sm:gap-1.5 max-sm:rounded-xl max-sm:px-2 max-sm:py-1.5 shadow-sm ${href ? "transition-[filter] hover:brightness-[0.97]" : ""}`}
      style={{ background: colors.bg }}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-card max-sm:size-7 max-sm:rounded-lg [&>svg]:max-sm:size-4">
        <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke={colors.ink} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {ICON_PATHS[icon]}
        </svg>
      </span>
      <span className="min-w-0">
        <span className="block text-xl leading-tight font-bold max-sm:text-base break-words" style={{ color: colors.ink }} data-testid={testId}>
          {value}
        </span>
        <span className="block text-[13px] leading-tight text-muted-foreground max-sm:inline max-sm:text-[11px]">{label}</span>
        {detail ? (
          <span className="mt-0.5 block text-[12px] leading-tight font-medium max-sm:mt-0 max-sm:ms-1 max-sm:inline max-sm:text-[11px]" style={{ color: colors.ink }} data-testid={testId ? `${testId}-detail` : undefined}>
            {detail}
          </span>
        ) : null}
        {alert ? (
          <span
            className="mt-0.5 flex items-center gap-1 text-[12px] leading-tight font-semibold text-warning max-sm:mt-0 max-sm:text-[11px]"
            data-testid={testId ? `${testId}-alert` : undefined}
          >
            <span className="size-1.5 shrink-0 rounded-full bg-warning" aria-hidden />
            {alert}
          </span>
        ) : null}
      </span>
    </div>
  );
  if (href && plain) {
    return (
      <a href={href} className="block no-underline">
        {body}
      </a>
    );
  }
  return href ? (
    <Link href={href} className="block no-underline">
      {body}
    </Link>
  ) : (
    body
  );
}
