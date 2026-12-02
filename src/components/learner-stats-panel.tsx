import {
  averageAppreciation,
  coveredHizbCount,
  coveragePercent,
  dayPresenceBars,
  estimateEndDate,
  formatAverageNumber,
  lastSevenDates,
  newSixteenthsByDay,
  shortDayLabel,
  shortMonthLabel,
  weeklyPace,
  type GradeStep,
} from "@/lib/core/stats";
import type { PresenceFact } from "@/lib/core/presence";
import type { Translator } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/types";
import { formatPercent } from "@/lib/core/dates";
import { AppreciationChart, PresenceBars } from "./stats-charts";
import { StatCard } from "./stat-card";

export function LearnerStatsPanel({
  board,
  recitations,
  facts,
  grades,
  today,
  delayDays,
  locale,
  t,
}: {
  board: { number: number; tone: string }[];
  recitations: { on: string; kind: string; validates: boolean; cancelled?: boolean; gradeValue?: number; labelFr: string; labelAr: string; portion: Parameters<typeof newSixteenthsByDay>[0][number]["portion"] }[];
  facts: PresenceFact[];
  grades: GradeStep[];
  today: string;
  delayDays: number;
  locale: Locale;
  t: Translator;
}) {
  const covered = coveredHizbCount(board);
  const percent = coveragePercent(covered);
  const history = recitations.map((item) => ({
    on: item.on,
    kind: item.kind,
    validates: item.validates,
    cancelled: item.cancelled,
    portion: item.portion,
  }));
  const pace = weeklyPace(newSixteenthsByDay(history), today, 4);
  const eta = estimateEndDate(covered, pace.hizbsPerWeek, today);
  const graded = recitations.filter((item) => !item.cancelled && item.gradeValue != null).slice().reverse();
  const summary = averageAppreciation(graded.map((item) => item.gradeValue as number), grades);
  const chartPoints = graded.slice(-12).map((item) => ({
    date: item.on,
    value: item.gradeValue as number,
    tick: shortDayLabel(item.on, locale),
  }));
  const week = lastSevenDates(today);
  const bars = dayPresenceBars(week, facts).map((bar) => ({ ...bar, tick: shortDayLabel(bar.date, locale) }));
  const presentDays = facts.filter((fact) => fact.held !== false && !fact.excused);
  const presenceTotal = new Set(presentDays.map((fact) => fact.date)).size;
  const presencePresent = new Set(presentDays.filter((fact) => !fact.absent).map((fact) => fact.date)).size;
  const presencePct = presenceTotal ? Math.round((presencePresent / presenceTotal) * 100) : null;
  const due = board.filter((cell) => cell.tone === "due");

  const paceLabel = pace.hizbsPerWeek >= 0.25
    ? t("stats.paceHizbs", { value: formatAverageNumber(pace.hizbsPerWeek, locale) })
    : t("stats.paceEighths", { value: formatAverageNumber(pace.eighthsPerWeek, locale) });
  const etaLabel = eta.kind === "done" ? t("stats.etaDone") : eta.kind === "unknown" ? t("stats.etaNone") : shortMonthLabel(eta.date, locale);
  const appreciationLabel = summary.average == null
    ? t("stats.appreciationEmpty")
    : summary.lower && summary.upper && summary.lower.value !== summary.upper.value
      ? `${locale === "ar" ? summary.lower.labelAr : summary.lower.labelFr} → ${locale === "ar" ? summary.upper.labelAr : summary.upper.labelFr}`
      : locale === "ar"
        ? (summary.lower?.labelAr ?? t("stats.appreciationEmpty"))
        : (summary.lower?.labelFr ?? t("stats.appreciationEmpty"));

  return (
    <section className="grid gap-6" data-testid="learner-stats">
      <h2 className="font-semibold">{t("stats.title")}</h2>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3" data-testid="learner-stats-metrics">
        <StatCard label={t("stats.covered")} value={`${covered} / 60`} detail={t("stats.coveredDetail", { percent: String(percent) })} tone="green" icon="book" />
        <StatCard label={t("stats.pace")} value={paceLabel} detail={t("stats.paceWeeks", { n: "4" })} tone="blue" icon="bars" />
        <StatCard label={t("stats.eta")} value={etaLabel} detail={eta.kind === "date" ? t("stats.etaDetail") : undefined} tone="teal" icon="calendar" />
        <StatCard
          label={t("stats.appreciation")}
          value={appreciationLabel}
          detail={summary.average == null ? t("stats.appreciationScale") : `${formatAverageNumber(summary.average, locale)} · ${t("stats.appreciationScale")}`}
          tone="orange"
          icon="bars"
        />
        <StatCard
          label={t("stats.presence")}
          value={presencePct == null ? t("stats.appreciationEmpty") : formatPercent(presencePct / 100, locale)}
          detail={t("stats.presenceDetail", { present: String(presencePresent), total: String(presenceTotal) })}
          tone="teal"
          icon="people"
        />
        <StatCard label={t("stats.due")} value={due.length ? t("stats.dueCount", { n: String(due.length) }) : t("stats.dueNone")} tone="red" icon="calendar" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <figure className="card-edu min-w-0 overflow-hidden p-3 sm:p-4">
          <figcaption className="mb-2 text-sm font-medium">{t("stats.chartGrades")}</figcaption>
          <p className="mb-2 text-xs text-muted-foreground">{t("stats.chartGradesCaption")}</p>
          {chartPoints.length ? (
            <AppreciationChart points={chartPoints} scale={grades} locale={locale} label={t("stats.chartGrades")} />
          ) : (
            <p className="text-sm text-muted-foreground">{t("common.none")}</p>
          )}
        </figure>
        <figure className="card-edu min-w-0 overflow-hidden p-3 sm:p-4">
          <figcaption className="mb-2 text-sm font-medium">{t("stats.chartPresence")}</figcaption>
          <p className="mb-2 text-xs text-muted-foreground">{t("stats.chartPresenceCaption")}</p>
          <PresenceBars bars={bars} label={t("stats.chartPresence")} captions={{ present: t("stats.present"), absent: t("stats.absent"), rest: t("stats.rest") }} />
        </figure>
      </div>
      {due.length ? (
        <div>
          <h3 className="mb-2 font-semibold">{t("stats.due")}</h3>
          <p className="mb-2 text-xs text-muted-foreground">{t("stats.dueThreshold", { n: String(delayDays) })}</p>
          <ul className="grid gap-2 text-sm">
            {due.map((cell) => (
              <li key={cell.number} className="card-edu px-3 py-2">
                {locale === "ar" ? `الحزب ${cell.number}` : `Hizb ${cell.number}`} · {t("stats.priority")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
