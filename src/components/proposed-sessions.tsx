import Link from "next/link";
import type { ReactNode } from "react";
import { CalendarClock, CheckCircle2, ChevronDown } from "lucide-react";
import type { Translator } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/types";
import { displayName } from "@/lib/names";
import { donePercent } from "@/lib/core/proposed-sessions";

type Named = { id: string; name: string; nameAr: string | null };
type PendingCircle = Named & { lines: { date: string; state: "missing" | "empty" }[] };

/** 1.7.0: a foldable list of the Séances page (« Pas faites » open by default, « Faites » below). */
export function FoldList({
  title,
  count,
  open,
  testId,
  children,
}: {
  title: string;
  count: number;
  open?: boolean;
  testId: string;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group mb-3 rounded-lg border border-border bg-card" data-testid={testId}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-semibold sm:text-base">
        <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
        <span className="min-w-0 flex-1">{title}</span>
        <span className="rounded-full bg-primary px-2 py-px text-xs font-medium text-primary-foreground tabular-nums">{count}</span>
      </summary>
      <div className="border-t border-border">{children}</div>
    </details>
  );
}

/**
 * 1.6.0 / 1.7.0: the dates still to record, grouped by circle. One row per planned date without a session or with an
 * empty one; the whole row opens the session sheet of that circle and date (nothing is created before it is saved).
 * Date only, never the time of the schedule.
 */
export function PendingSessions({
  circles,
  withoutSchedule,
  locale,
  t,
}: {
  circles: PendingCircle[];
  withoutSchedule: Named[];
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
  const shown = circles.filter((circle) => circle.lines.length);
  return (
    <div data-testid="proposed-sessions">
      {shown.length === 0 ? (
        <p className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground" data-testid="proposed-empty">
          <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
          {t("proposed.allDone")}
        </p>
      ) : (
        <div className="divide-y divide-border">
          {shown.map((circle) => (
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
      {withoutSchedule.length ? (
        <p className="border-t border-border px-3 py-1.5 text-xs text-muted-foreground" data-testid="proposed-no-schedule">
          {t("proposed.noSchedule", { names: withoutSchedule.map(name).join("، ") })}
        </p>
      ) : null}
    </div>
  );
}

export type RecapRow = { key: string; href: string; label: string; planned: number; done: number };

/** 1.7.0: director recap of the month, by circle or by teacher; the whole row opens the two lists of that scope. */
export function SessionRecap({ rows, t }: { rows: RecapRow[]; t: Translator }) {
  const total = rows.reduce((sum, row) => ({ planned: sum.planned + row.planned, done: sum.done + row.done }), { planned: 0, done: 0 });
  const rate = (row: { planned: number; done: number }) => {
    const value = donePercent(row);
    return value == null ? "—" : `${value} %`;
  };
  const cell = "px-2 py-1.5 text-center tabular-nums";
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card" data-testid="plan-recap">
      <table className="w-full table-fixed text-sm">
        <thead className="bg-primary text-xs text-primary-foreground">
          <tr>
            <th className="w-[38%] px-2 py-1.5 text-start font-medium">{t("plan.scope")}</th>
            <th className="px-1 py-1.5 font-medium">{t("plan.planned")}</th>
            <th className="px-1 py-1.5 font-medium">{t("plan.done")}</th>
            <th className="px-1 py-1.5 font-medium">{t("plan.pending")}</th>
            <th className="px-1 py-1.5 font-medium">%</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => {
            const pending = row.planned - row.done;
            return (
              <tr key={row.key} className="relative hover:bg-muted" data-testid="plan-recap-row">
                <td className="truncate px-2 py-1.5">
                  <Link href={row.href} className="after:absolute after:inset-0">
                    {row.label}
                  </Link>
                </td>
                <td className={cell}>{row.planned}</td>
                <td className={cell}>{row.done}</td>
                <td className={`${cell} ${pending ? "font-semibold text-destructive" : ""}`}>{pending}</td>
                <td className={`${cell} font-semibold`}>{rate(row)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="border-t border-border bg-muted/50 font-semibold">
          <tr>
            <td className="px-2 py-1.5">{t("plan.total")}</td>
            <td className={cell}>{total.planned}</td>
            <td className={cell}>{total.done}</td>
            <td className={cell}>{total.planned - total.done}</td>
            <td className={cell}>{rate(total)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** 1.7.0: the home keeps one short line towards the Séances page, only when something is left to record. */
export function PendingSessionsLink({ total, month, t }: { total: number; month: string; t: Translator }) {
  if (!total) return null;
  return (
    <Link
      href={`/sessions?month=${month}`}
      className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-muted"
      data-testid="proposed-link"
    >
      <CalendarClock className="size-4 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1">{t("plan.homeLink", { n: total })}</span>
      <span aria-hidden className="inline-block text-muted-foreground rtl:rotate-180">→</span>
    </Link>
  );
}
