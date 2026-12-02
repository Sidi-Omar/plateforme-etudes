import { formatDate } from "@/lib/core/dates";
import type { Locale } from "@/lib/i18n/types";
import type { Translator } from "@/lib/i18n/translate";
import { formatHizbPosition } from "@/modules/quran/format";
import type { HomeProgress } from "@/server/queries/home-progress";

type Ready = Extract<HomeProgress, { status: "ok" }>;

/** 1.5.0: « Avancement » tab of the personal link: hizb map (same colours as the staff tab) and last graded recitations. */
export function HomeProgressView({ progress, locale, t }: { progress: Ready; locale: Locale; t: Translator }) {
  const acquired = progress.board.filter((cell) => cell.tone === "acquired" || cell.tone === "due").length;
  const due = progress.board.filter((cell) => cell.tone === "due").length;
  const started = progress.board.filter((cell) => cell.tone === "started").length;
  return (
    <section className="grid gap-4" data-testid="home-progress">
      <div className="card-edu grid gap-3 p-4">
        <p className="text-2xl font-bold text-primary" data-testid="home-progress-acquired">
          {acquired}/60 <span className="text-sm font-medium text-muted-foreground">{t("advance.acquired")}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {due} {t("advance.due")} · {started} {t("advance.started")}
        </p>
        {progress.board.every((cell) => cell.tone === "empty") ? <p className="text-sm text-muted-foreground">{t("learner.noProgress")}</p> : null}
        <div className="grid grid-cols-6 gap-1 sm:grid-cols-10" data-testid="home-progress-board">
          {progress.board.map((hizb) => (
            <div
              key={hizb.number}
              data-tone={hizb.tone}
              className="flex h-8 items-center justify-center rounded text-xs font-semibold"
              style={{
                background: hizb.tone === "due" ? "var(--due)" : hizb.tone === "acquired" ? "var(--success)" : hizb.tone === "started" ? "var(--started)" : "var(--border)",
                color: hizb.tone === "due" || hizb.tone === "acquired" ? "var(--success-foreground)" : "var(--primary)",
              }}
            >
              {hizb.number}
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-2">
        <h2 className="font-semibold">{t("home.lastRecitations")}</h2>
        {progress.recitations.length === 0 ? <p className="text-sm text-muted-foreground">{t("learner.noProgress")}</p> : null}
        <ul className="grid gap-2 text-sm" data-testid="home-progress-recitations">
          {progress.recitations.slice(0, 10).map((record) => {
            const label = locale === "ar" ? record.labelAr : record.labelFr;
            const position = formatHizbPosition(record.portion, locale);
            return (
              <li key={record.id} className={`card-edu px-3 py-2 ${record.validates ? "" : "border border-due-border bg-due-soft"}`}>
                <span className="block text-xs text-muted-foreground">{formatDate(record.on, locale)}</span>
                {locale === "ar" ? <bdi dir="rtl">{`${position}، ${label}`}</bdi> : `${position}, ${label}`}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
