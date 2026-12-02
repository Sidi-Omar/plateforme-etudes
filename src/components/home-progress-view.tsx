import { formatDate, formatPercent } from "@/lib/core/dates";
import { presenceLines } from "@/lib/core/presence";
import { averageAppreciation, formatAverageNumber, shortDayLabel } from "@/lib/core/stats";
import type { Locale } from "@/lib/i18n/types";
import type { Translator } from "@/lib/i18n/translate";
import { formatHizbPosition } from "@/modules/quran/format";
import type { HomeProgress } from "@/server/queries/home-progress";
import { AppreciationChart } from "./stats-charts";
import { StatCard } from "./stat-card";
import { HomeBadge, HomeMapLegend } from "./home-badge";

type Ready = Extract<HomeProgress, { status: "ok" }>;

function daysBefore(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

/**
 * 1.5.0: « Avancement » tab of the personal link: acquired hizbs, presence and revision grades of the
 * last 30 days, grade chart, hizb map (same colours as the staff tab) and last graded recitations.
 */
export function HomeProgressView({ progress, locale, t }: { progress: Ready; locale: Locale; t: Translator }) {
  const acquired = progress.board.filter((cell) => cell.tone === "acquired" || cell.tone === "due").length;
  const due = progress.board.filter((cell) => cell.tone === "due").length;
  const started = progress.board.filter((cell) => cell.tone === "started").length;

  const line = presenceLines(progress.presence)[0] ?? { present: 0, total: 0 };
  const presencePct = line.total ? Math.round((line.present / line.total) * 100) : null;

  const since = daysBefore(progress.today, 29);
  const revisions = progress.recitations
    .filter((item) => item.kind === "revision" && item.gradeValue != null && item.on >= since)
    .slice()
    .reverse();
  const summary = averageAppreciation(revisions.map((item) => item.gradeValue as number), progress.grades);
  const pick = (step: { labelFr: string; labelAr: string } | null) => (step ? (locale === "ar" ? step.labelAr : step.labelFr) : null);
  const averageLabel =
    summary.average == null
      ? t("stats.appreciationEmpty")
      : summary.lower && summary.upper && summary.lower.value !== summary.upper.value
        ? `${pick(summary.lower)} → ${pick(summary.upper)}`
        : (pick(summary.lower) ?? t("stats.appreciationEmpty"));
  // Home revisions (30 days): never change a colour, only add a count. « À faire vérifier » = due at the
  // centre but refreshed at home: the hizbs the teacher should hear first.
  const homeHizbs = Object.keys(progress.homeDays).length;
  const toCheck = progress.board.filter((cell) => cell.tone === "due" && (progress.homeDays[cell.number] ?? 0) > 0).length;
  // Chart: every grade received in class over the 30 days (lessons and revisions), oldest first.
  const graded = progress.recitations
    .filter((item) => item.gradeValue != null && item.on >= since)
    .slice()
    .reverse();
  const points = graded.map((item) => ({ date: item.on, value: item.gradeValue as number, tick: shortDayLabel(item.on, locale) }));

  return (
    <section className="grid gap-4" data-testid="home-progress">
      <div className="grid grid-cols-2 gap-2.5" data-testid="home-progress-metrics">
        <StatCard label={t("advance.acquired")} value={`${acquired} / 60`} detail={`${due} ${t("advance.due")} · ${started} ${t("advance.started")}`} tone="green" icon="book" testId="home-progress-acquired" />
        <StatCard
          label={t("home.presence30")}
          value={presencePct == null ? t("stats.appreciationEmpty") : formatPercent(presencePct / 100, locale)}
          detail={t("stats.presenceDetail", { present: String(line.present), total: String(line.total) })}
          tone="teal"
          icon="people"
          testId="home-progress-presence"
        />
        <StatCard
          label={t("home.revisionAverage30")}
          value={averageLabel}
          detail={summary.average == null ? undefined : `${formatAverageNumber(summary.average, locale)} · ${t("home.revisionsCount", { n: String(revisions.length) })}`}
          tone="orange"
          icon="bars"
          testId="home-progress-average"
        />
        <StatCard
          label={t("home.homeRevisions30")}
          value={t("home.daysCount", { n: String(progress.homeActiveDays) })}
          detail={t("home.hizbsRevised", { n: String(homeHizbs) })}
          tone="blue"
          icon="calendar"
          testId="home-progress-home"
        />
        <StatCard
          label={t("home.toCheck")}
          value={String(toCheck)}
          detail={t("home.toCheckDetail")}
          tone="red"
          icon="book"
          testId="home-progress-tocheck"
        />
      </div>

      <figure className="card-edu min-w-0 overflow-hidden p-3 sm:p-4" data-testid="home-progress-chart">
        <figcaption className="mb-2 text-sm font-medium">{t("home.gradeChart30")}</figcaption>
        {points.length ? (
          <AppreciationChart points={points} scale={progress.grades} locale={locale} label={t("home.gradeChart30")} />
        ) : (
          <p className="text-sm text-muted-foreground">{t("home.noGrades30")}</p>
        )}
      </figure>

      <div className="card-edu grid gap-3 p-4">
        <h2 className="font-semibold">{t("home.map")}</h2>
        {progress.board.every((cell) => cell.tone === "empty") ? <p className="text-sm text-muted-foreground">{t("learner.noProgress")}</p> : null}
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10" data-testid="home-progress-board">
          {progress.board.map((hizb) => (
            <div
              key={hizb.number}
              data-tone={hizb.tone}
              className="relative flex h-9 items-center justify-center rounded text-xs font-semibold"
              style={{
                background: hizb.tone === "due" ? "var(--due)" : hizb.tone === "acquired" ? "var(--success)" : hizb.tone === "started" ? "var(--started)" : "var(--border)",
                color: hizb.tone === "due" || hizb.tone === "acquired" ? "var(--success-foreground)" : "var(--primary)",
              }}
            >
              {hizb.number}
              <HomeBadge days={progress.homeDays[hizb.number]} />
            </div>
          ))}
        </div>
        <HomeMapLegend t={t} />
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
