import Link from "next/link";
import { CalendarClock, CheckCircle2 } from "lucide-react";
import type { Translator } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/types";
import { displayName } from "@/lib/names";

type Named = { id: string; name: string; nameAr: string | null };

/**
 * 1.6.0: « حصص تنتظر التسجيل » block of the home page (director and teacher). One row per planned date without a
 * session or with an empty one; the whole row opens the session sheet of that circle and date (nothing is created
 * before it is saved). Date only, never the time of the schedule.
 */
export function ProposedSessions({
  data,
  locale,
  t,
}: {
  data: { total: number; circles: (Named & { lines: { date: string; state: "missing" | "empty" }[] })[]; withoutSchedule: Named[] };
  locale: Locale;
  t: Translator;
}) {
  const format = new Intl.DateTimeFormat(locale === "ar" ? "ar-MA" : "fr-MA", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const name = (row: Named) => displayName({ name: row.name, nameAr: row.nameAr }, locale);
  return (
    <section className="rounded-lg border border-border bg-card" data-testid="proposed-sessions">
      <h2 className="flex items-center gap-2 border-b border-border px-3 py-2 text-sm font-semibold sm:text-base">
        <CalendarClock className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">{t("proposed.title")}</span>
        {data.total > 0 ? (
          <span className="rounded-full bg-primary px-2 py-px text-xs font-medium text-primary-foreground tabular-nums" data-testid="proposed-count">
            {data.total}
          </span>
        ) : null}
      </h2>
      {data.total === 0 ? (
        <p className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground" data-testid="proposed-empty">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
          {t("proposed.allDone")}
        </p>
      ) : (
        <div className="divide-y divide-border">
          {data.circles.map((circle) => (
            <div key={circle.id} className="px-3 py-1.5" data-testid="proposed-circle">
              <p className="flex items-center gap-2 py-0.5 text-xs font-semibold text-muted-foreground">
                <span className="min-w-0 flex-1 truncate">{name(circle)}</span>
                <span className="tabular-nums">{circle.lines.length}</span>
              </p>
              <ul>
                {circle.lines.map((line) => (
                  <li key={line.date}>
                    <Link
                      href={`/sessions?group=${circle.id}&date=${line.date}`}
                      className="flex items-center gap-2 rounded-md py-1 text-sm hover:bg-muted"
                      data-testid="proposed-line"
                    >
                      <span className="min-w-0 flex-1 truncate">{format.format(new Date(`${line.date}T00:00:00Z`))}</span>
                      <span
                        className={`shrink-0 rounded-full px-1.5 text-[11px] leading-4 ${
                          line.state === "missing" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {t(line.state === "missing" ? "proposed.missing" : "proposed.empty")}
                      </span>
                      <span className="inline-flex h-6 shrink-0 items-center rounded-md bg-primary px-2.5 text-[11px] font-medium text-primary-foreground sm:h-8 sm:text-xs">
                        {t("proposed.record")}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {data.withoutSchedule.length ? (
        <p className="border-t border-border px-3 py-1.5 text-xs text-muted-foreground" data-testid="proposed-no-schedule">
          {t("proposed.noSchedule", { names: data.withoutSchedule.map(name).join("، ") })}
        </p>
      ) : null}
    </section>
  );
}
