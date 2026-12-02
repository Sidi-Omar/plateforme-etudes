import type { CircleStats } from "@/server/stats-queries";
import type { Translator } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/types";
import { formatPercent } from "@/lib/core/dates";
import { shortDayLabel } from "@/lib/core/stats";
import { displayName } from "@/lib/names";
import { PresenceBars } from "./stats-charts";
import { StatCard } from "./stat-card";
import { StatsFilters } from "./stats-filters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TH = "bg-primary text-primary-foreground";
const TH_CELL = "px-3 py-2 font-medium";

export function GroupStatsPanel({
  stats,
  role,
  locale,
  t,
}: {
  stats: CircleStats;
  role: "teacher" | "director";
  locale: Locale;
  t: Translator;
}) {
  const rate = stats.totals.expected > 0 ? Math.round((stats.totals.presences / stats.totals.expected) * 100) : null;
  const bars = stats.weekBars.map((bar) => ({ ...bar, tick: shortDayLabel(bar.date, locale) }));
  return (
    <section className="mb-6 grid gap-4" data-testid={role === "teacher" ? "teacher-stats" : "director-stats"}>
      <h2 className="font-semibold">{t("stats.title")}</h2>
      <StatsFilters
        period={stats.period}
        periodLabel={t("dashboard.month")}
        monthOption={t("stats.periodMonth")}
        weekOption={t("stats.periodWeek")}
        teacherId={stats.teacherId ?? ""}
        teacherLabel={t("stats.filterTeacher")}
        allTeachers={t("stats.allTeachers")}
        teachers={
          role === "director"
            ? stats.teachers.map((teacher) => ({
                id: teacher.id,
                name: displayName({ fullName: teacher.fullName, fullNameAr: teacher.fullNameAr }, locale),
              }))
            : undefined
        }
      />
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4" data-testid="group-stats-metrics">
        <StatCard
          label={role === "teacher" ? t("stats.circles") : t("stats.circlesDirector")}
          value={String(stats.totals.circles)}
          detail={t("stats.studentsDetail", { n: String(stats.totals.students) })}
          tone="blue"
          icon="building"
        />
        <StatCard label={t("stats.sessions")} value={String(stats.totals.sessions)} tone="teal" icon="calendar" />
        <StatCard
          label={t("stats.presences")}
          value={String(stats.totals.presences)}
          detail={rate == null ? undefined : t("stats.presenceRate", { percent: String(rate) })}
          tone="green"
          icon="people"
        />
        <StatCard label={t("stats.recitations")} value={String(stats.totals.recitations)} tone="orange" icon="book" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2" data-testid="group-stats-row">
        <figure className="card-edu min-w-0 overflow-hidden p-3 sm:p-4" data-testid="group-presence-chart">
          <figcaption className="mb-2 text-sm font-medium">{t("stats.chartPresence")}</figcaption>
          <PresenceBars bars={bars} label={t("stats.chartPresence")} />
        </figure>
        {role === "teacher" ? (
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <h3 className="sr-only">{t("stats.byCircle")}</h3>
            <Table className="w-full min-w-[28rem] text-sm">
              <TableHeader>
                <TableRow className={TH}>
                  <TableHead className={`${TH_CELL} text-start`}>{t("stats.colCircle")}</TableHead>
                  <TableHead className={`${TH_CELL} text-end`}>{t("group.members")}</TableHead>
                  <TableHead className={`${TH_CELL} text-end`}>{t("stats.sessions")}</TableHead>
                  <TableHead className={`${TH_CELL} text-end`}>{t("stats.presences")}</TableHead>
                  <TableHead className={`${TH_CELL} text-end`}>{t("stats.recitations")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.circles.map((circle) => (
                  <TableRow key={circle.id} className="border-t border-border">
                    <TableCell className="px-3 py-2">{displayName({ name: circle.name, nameAr: circle.nameAr }, locale)}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{circle.students}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{circle.sessions}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{circle.expected ? `${circle.present} / ${circle.expected}` : circle.present}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{circle.recitations}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <h3 className="sr-only">{t("stats.byTeacher")}</h3>
            <Table className="w-full min-w-[28rem] text-sm">
              <TableHeader>
                <TableRow className={TH}>
                  <TableHead className={`${TH_CELL} text-start`}>{t("stats.colTeacher")}</TableHead>
                  <TableHead className={`${TH_CELL} text-end`}>{t("stats.circlesDirector")}</TableHead>
                  <TableHead className={`${TH_CELL} text-end`}>{t("stats.sessions")}</TableHead>
                  <TableHead className={`${TH_CELL} text-end`}>{t("stats.presences")}</TableHead>
                  <TableHead className={`${TH_CELL} text-end`}>{t("stats.recitations")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.teachersSummary.map((row) => (
                  <TableRow key={row.id} className="border-t border-border">
                    <TableCell className="px-3 py-2">{displayName({ fullName: row.fullName, fullNameAr: row.fullNameAr }, locale)}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{row.circles}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{row.sessions}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{row.presences}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{row.recitations}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      {role === "teacher" ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <h3 className="px-3 pt-3 text-sm font-medium">{t("stats.myStudents")}</h3>
          <Table className="mt-2 w-full min-w-[40rem] text-sm" data-testid="teacher-students">
            <TableHeader>
              <TableRow className={TH}>
                <TableHead className={`${TH_CELL} text-start`}>{t("stats.colStudent")}</TableHead>
                <TableHead className={`${TH_CELL} text-start`}>{t("stats.colCircle")}</TableHead>
                <TableHead className={`${TH_CELL} text-end`}>{t("stats.colHizbs")}</TableHead>
                <TableHead className={`${TH_CELL} text-end`}>{t("stats.colPresence")}</TableHead>
                <TableHead className={`${TH_CELL} text-end`}>{t("stats.colRecitations")}</TableHead>
                <TableHead className={`${TH_CELL} text-start`}>{t("stats.colAlert")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stats.students.map((row) => (
                <TableRow key={`${row.id}-${row.groupId}`} className="border-t border-border">
                  <TableCell className="px-3 py-2">{displayName({ fullName: row.fullName, fullNameAr: row.fullNameAr }, locale)}</TableCell>
                  <TableCell className="px-3 py-2">{displayName({ name: row.groupName, nameAr: row.groupNameAr }, locale)}</TableCell>
                  <TableCell className="px-3 py-2 text-end">{row.covered} / 60</TableCell>
                  <TableCell className="px-3 py-2 text-end">
                    {row.presencePercent == null ? t("common.none") : `${row.presencePresent} / ${row.presenceTotal} · ${formatPercent(row.presencePercent / 100, locale)}`}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-end">{row.recitations}</TableCell>
                  <TableCell className="px-3 py-2">
                    {row.dueCount > 0
                      ? t("stats.alertDue", { n: String(row.dueCount) })
                      : locale === "ar"
                        ? row.appreciationLabelAr ?? t("common.none")
                        : row.appreciationLabelFr ?? t("common.none")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </section>
  );
}
