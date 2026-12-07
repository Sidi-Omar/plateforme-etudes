import { formatDate, formatPercent } from "@/lib/core/dates";
import { presenceLines } from "@/lib/core/presence";
import { sessionJournal } from "@/lib/core/session-journal";
import { averageAppreciation, formatAverageNumber, shortDayLabel } from "@/lib/core/stats";
import type { Locale } from "@/lib/i18n/types";
import type { Translator } from "@/lib/i18n/translate";
import { formatHizbPosition } from "@/modules/quran/format";
import { hizbCellBackground } from "@/modules/quran/prior";
import type { HomeProgress } from "@/server/queries/home-progress";
import { AppreciationChart } from "./stats-charts";
import { StatCard } from "./stat-card";
import { HomeBadge, HomeMapLegend } from "./home-badge";

type Ready = Extract<HomeProgress, { status: "ok" }>;

const JOURNAL_KEYS = {
  present: "home.jPresent",
  late: "home.jLate",
  absent: "home.jAbsent",
  excused: "home.jExcused",
  unmarked: "home.jUnmarked",
} as const;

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
  const journal = sessionJournal(progress.presence, progress.recitations, since, progress.today);

  return (
    <section className="grid gap-4" data-testid="home-progress">
      <p className="text-sm text-muted-foreground">{t("home.metricsHint")}</p>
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
        <figcaption className="mb-2 text-sm">
          <span className="font-medium">{t("home.gradeChart30")}</span>
          <span className="block text-xs text-muted-foreground">{t("home.chartHint")}</span>
        </figcaption>
        {points.length ? (
          <AppreciationChart points={points} scale={progress.grades} locale={locale} label={t("home.gradeChart30")} />
        ) : (
          <p className="text-sm text-muted-foreground">{t("home.noGrades30")}</p>
        )}
      </figure>

      <div className="card-edu grid gap-3 p-4">
        <h2 className="font-semibold">{t("home.map")}</h2>
        <p className="-mt-2 text-sm text-muted-foreground">{t("home.mapHint")}</p>
        {progress.board.every((cell) => cell.tone === "empty") ? <p className="text-sm text-muted-foreground">{t("learner.noProgress")}</p> : null}
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10" data-testid="home-progress-board">
          {progress.board.map((hizb) => (
            <div
              key={hizb.number}
              data-tone={hizb.tone}
              data-revised={hizb.revised || undefined}
              className="relative flex h-9 items-center justify-center rounded text-xs font-semibold"
              style={{
                background: hizbCellBackground(hizb),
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

      {/* 1.6.6: what was done at each session of the last 30 days, in sentences, newest first. */}
      <div className="grid gap-2" data-testid="home-journal">
        <h2 className="font-semibold">{t("home.journalTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("home.journalHint")}</p>
        {journal.length === 0 ? <p className="text-sm text-muted-foreground">{t("home.journalEmpty")}</p> : null}
        <ul className="grid gap-2 text-sm" data-testid="home-progress-recitations">
          {journal.map((day) => (
            <li
              key={day.date}
              data-status={day.status}
              className={`card-edu border-s-4 px-3 py-2 ${
                day.status === "present" || day.status === "late" ? "border-s-success" : day.status === "absent" ? "border-s-destructive" : "border-s-border"
              }`}
            >
              <p>
                <span className="font-semibold">{formatDate(day.date, locale)}</span>
                {" · "}
                {t(JOURNAL_KEYS[day.status])}
                {(day.status === "present" || day.status === "late") && day.recitations.length === 0 ? ` · ${t("home.jNoRecitation")}` : ""}
              </p>
              {day.recitations.length ? (
                <ul className="mt-1 grid gap-0.5">
                  {day.recitations.map((record) => {
                    const grade = locale === "ar" ? record.labelAr : record.labelFr;
                    const position = formatHizbPosition(record.portion, locale);
                    const text = t(record.kind === "new" ? "home.jNew" : "home.jRevision", { portion: position, grade: grade || "—" });
                    return (
                      // A grade that does not validate (« à revoir ») is already in the sentence; the line is only tinted.
                      <li key={record.id} className={record.validates ? "" : "-mx-1 rounded bg-due-soft px-1"}>
                        {locale === "ar" ? <bdi dir="rtl">{text}</bdi> : text}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
