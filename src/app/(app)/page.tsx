import { ScrollIntoView } from "@/components/scroll-into-view";
import Link from "next/link";
import { StatCard } from "@/components/stat-card";
import { PageHeader, PrimaryLink } from "@/components/ui-bits";
import { PortalHome } from "@/components/portal-home";
import { formatDate, formatMad } from "@/lib/core/dates";
import { displayName } from "@/lib/names";
import {
  canManage,
  dashboardData,
  homeRevisionTotals,
  listEstablishments,
  monthDashboard,
  portalCards,
  sessionPlanFor,
  requireProfile,
} from "@/server/queries";
import { PendingSessionsLink } from "@/components/proposed-sessions";
import { missingCount, sessionTone } from "@/lib/core/session-result";
import { CenterFilter } from "@/components/center-filter";
import { MonthFilter } from "@/components/month-filter";
import { formatRecitation, recitationGrade } from "@/modules/quran/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; presence?: string; center?: string; view?: string; list?: string }>;
}) {
  const ctx = await requireProfile();
  const query = await searchParams;
  if (ctx.profile.role === "guardian" || ctx.profile.role === "learner") {
    const cards = await portalCards();
    return <PortalHome cards={cards} locale={ctx.locale} t={ctx.t} />;
  }
  if (ctx.profile.role === "super_admin") {
    const all = await listEstablishments();
    const centers = query.center ? all.filter((center) => center.id === query.center) : all;
    const tagSa = ctx.locale === "ar" ? "ar-MA" : "fr-MA";
    const n = (value: number) => value.toLocaleString(tagSa);
    const sum = (pick: (center: (typeof all)[number]) => number) => centers.reduce((total, center) => total + pick(center), 0);
    const headSa = "bg-primary text-primary-foreground";
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <PageHeader
          title={ctx.t("dashboard.platform")}
          action={<PrimaryLink href="/establishments">{ctx.t("establishment.new")}</PrimaryLink>}
        />
        <CenterFilter
          label={ctx.t("dashboard.centerFilter")}
          value={query.center ?? ""}
          allLabel={ctx.t("dashboard.allCenters")}
          centers={all.map((center) => ({
            id: center.id,
            name: displayName({ fullName: center.name, fullNameAr: center.nameAr }, ctx.locale),
          }))}
        />
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" data-testid="platform-summary">
          <StatCard label={ctx.t("dashboard.centers")} value={n(centers.length)} href="/establishments" testId="platform-centers" tone="blue" icon="building" />
          <StatCard label={ctx.t("dashboard.staff")} value={n(sum((center) => center.directors + center.teachers))} testId="platform-staff" tone="teal" icon="people" />
          <StatCard label={ctx.t("dashboard.learnersCount")} value={n(sum((center) => center.learners))} testId="platform-learners" tone="green" icon="people" />
        </section>
        <section>
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <Table className="w-full text-sm" data-testid="platform-centers-table">
              <TableHeader>
                <TableRow className={headSa}>
                  <TableHead className="px-3 py-2 text-start font-medium">{ctx.t("dashboard.centerCol")}</TableHead>
                  <TableHead className="px-3 py-2 text-start font-medium">{ctx.t("establishment.city")}</TableHead>
                  <TableHead className="px-3 py-2 text-end font-medium">{ctx.t("dashboard.directorsCol")}</TableHead>
                  <TableHead className="px-3 py-2 text-end font-medium">{ctx.t("dashboard.teachersCol")}</TableHead>
                  <TableHead className="px-3 py-2 text-end font-medium">{ctx.t("dashboard.staff")}</TableHead>
                  <TableHead className="px-3 py-2 text-end font-medium">{ctx.t("dashboard.learnersCount")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {centers.map((center) => (
                  <TableRow key={center.id} className="border-t border-border">
                    <TableCell className="px-3 py-2">
                      <Link href={`/establishments?center=${center.id}&tab=fiche`} className="font-medium text-primary">
                        {displayName({ fullName: center.name, fullNameAr: center.nameAr }, ctx.locale)}
                      </Link>
                      {center.active ? null : <span className="ms-2 text-xs text-muted-foreground">{ctx.t("life.archived")}</span>}
                    </TableCell>
                    <TableCell className="px-3 py-2">{center.city ?? ""}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{n(center.directors)}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{n(center.teachers)}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{n(center.directors + center.teachers)}</TableCell>
                    <TableCell className="px-3 py-2 text-end">{n(center.learners)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="border-t-2 border-border font-semibold">
                  <TableCell className="px-3 py-2" colSpan={2}>{ctx.t("dashboard.total")}</TableCell>
                  <TableCell className="px-3 py-2 text-end">{n(sum((center) => center.directors))}</TableCell>
                  <TableCell className="px-3 py-2 text-end">{n(sum((center) => center.teachers))}</TableCell>
                  <TableCell className="px-3 py-2 text-end">{n(sum((center) => center.directors + center.teachers))}</TableCell>
                  <TableCell className="px-3 py-2 text-end">{n(sum((center) => center.learners))}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </section>
      </div>
    );
  }

  const manage = canManage(ctx.profile.role);
  // 1.5.2: home revisions are teaching information for the teacher (not shown to the centre administration).
  const teacher = ctx.profile.role === "teacher";
  const homeFrom = (() => {
    const date = new Date(`${ctx.today.iso}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - 29);
    return date.toISOString().slice(0, 10);
  })();
  const [month, money, home] = await Promise.all([
    monthDashboard(query.month ?? ctx.today.iso.slice(0, 7)),
    manage ? dashboardData() : Promise.resolve(null),
    teacher ? homeRevisionTotals(homeFrom, ctx.today.iso) : Promise.resolve(null),
  ]);
  // 1.6.0 / 1.6.1: sessions to regularise for the month shown (director and teacher only; null for other roles).
  const proposed = await sessionPlanFor(month.month, ctx.today.iso);
  const tag = ctx.locale === "ar" ? "ar-MA" : "fr-MA";
  const count = (n: number) => n.toLocaleString(tag);
  const [year, mon] = month.month.split("-").map(Number);
  const monthLabel = new Date(Date.UTC(year, mon - 1, 1)).toLocaleDateString(tag, { month: "long", year: "numeric", timeZone: "UTC" });
  const showPresence = query.presence === "1";
  const showAbsents = showPresence && query.view === "absents";
  const showSessions = !showPresence && query.list === "sessions";
  const showRecitations = !showPresence && query.list === "recitations";
  const kindLabel = (kind: string) => ctx.t(kind === "revision" ? "dashboard.kindRevision" : kind === "exam" ? "dashboard.kindExam" : "dashboard.kindNew");
  const base = `/?month=${month.month}`;
  const circle = (row: { name: string; nameAr: string | null }) => displayName({ name: row.name, nameAr: row.nameAr }, ctx.locale);
  const head = "bg-primary text-primary-foreground";
  // 1.6.3: held sessions of the month whose answers are not all in (the complete ones are deduced).
  const incomplete = month.sessionList.filter((row) => row.held && ["partial", "none"].includes(sessionTone(row))).length;
  const circleCols = ["dashboard.mSessions", "dashboard.mPresences", "dashboard.mRecitations", "dashboard.mAbsences"];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-6">
      {/* Req-167.a: no « Enregistrer un paiement » here (it lives in Paiements); the month applies on change.
          1.5.8: the visible title is now the h1 of the header's second row (app-frame), so none here. */}
      <MonthFilter label={ctx.t("dashboard.month")} value={month.month} max={ctx.today.iso.slice(0, 7)} />
      <section className="grid grid-cols-2 gap-1.5 sm:gap-2.5 lg:grid-cols-4" data-testid="month-summary">
        <StatCard
          label={ctx.t("dashboard.mSessions")}
          value={count(month.totals.sessions)}
          href={showSessions ? base : `${base}&list=sessions#sessions-list`}
          alert={incomplete ? ctx.t("result.incompleteCount", { n: count(incomplete) }) : undefined}
          plain
          testId="month-sessions"
          tone="blue"
          icon="calendar"
        />
        <StatCard
          label={ctx.t("dashboard.mPresence")}
          value={month.presenceAverage == null ? ctx.t("common.none") : `${count(month.presenceAverage)} %`}
          detail={ctx.t("dashboard.presencesCount", { n: count(month.totals.presences) })}
          href={showPresence ? base : `${base}&presence=1#presence-list`}
          plain
          testId="month-presence"
          tone="teal"
          icon="people"
        />
        <StatCard
          label={ctx.t("dashboard.mRecitations")}
          value={count(month.totals.recitations)}
          href={showRecitations ? base : `${base}&list=recitations#recitations-list`}
          plain
          testId="month-recitations"
          tone="green"
          icon="book"
        />
        {home ? (
          <StatCard
            label={ctx.t("home.stat30")}
            value={count(home.days)}
            detail={ctx.t("home.stat30Detail", { n: count(home.learners) })}
            href="/home-revisions"
            plain
            testId="home-revisions-30"
            tone="teal"
            icon="book"
          />
        ) : null}
        {money ? <StatCard label={ctx.t("dashboard.unpaid")} value={formatMad(money.unpaid, ctx.locale)} href="/payments" tone="red" icon="wallet" /> : null}
      </section>
      {/* 1.6.1: one short line; the full lists live on the Séances page. */}
      {proposed ? <PendingSessionsLink total={proposed.total} month={month.month} t={ctx.t} /> : null}
      {showSessions ? (
        <section id="sessions-list" data-testid="sessions-list" className="scroll-mt-44">
          <ScrollIntoView />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2>{ctx.t("dashboard.sessionsTitle", { month: monthLabel })}</h2>
            <a href={base} className="text-sm text-primary">
              {ctx.t("dashboard.close")}
            </a>
          </div>
          {month.sessionList.length === 0 ? (
            <p className="text-sm text-muted-foreground">{ctx.t("dashboard.noPresence")}</p>
          ) : (
            <ul className="grid gap-2">
              {month.sessionList.map((row) => {
                const tone = sessionTone(row);
                const missing = missingCount(row.result);
                return (
                <li key={row.id} data-testid="month-session" data-tone={tone}>
                  <Link
                    href={
                      tone === "complete" || tone === "rest"
                        ? `/sessions?group=${row.groupId}&date=${row.date}&view=synthese`
                        : `/sessions?group=${row.groupId}&date=${row.date}`
                    }
                    className={`block rounded-xl border border-border border-s-4 bg-card px-3 py-2.5 text-sm no-underline hover:border-brand-accent ${
                      tone === "complete" ? "border-s-success" : tone === "partial" ? "border-s-warning" : tone === "rest" ? "border-s-border" : "border-s-destructive"
                    }`}
                  >
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-semibold text-primary">{formatDate(row.date, ctx.locale)}</span>
                      <span className="font-medium text-primary">{circle({ name: row.groupName, nameAr: row.groupNameAr })}</span>
                    </span>
                    <span
                      className={`mt-1 inline-block rounded-full px-2 text-[11px] leading-5 font-medium ${
                        tone === "complete"
                          ? "bg-success/15 text-success"
                          : tone === "rest"
                            ? "bg-muted text-muted-foreground"
                            : tone === "partial"
                            ? "bg-warning/15 text-warning"
                            : "bg-destructive/10 text-destructive"
                      }`}
                      data-testid="month-session-completeness"
                    >
                      {tone === "complete" ? ctx.t("result.complete") : tone === "rest" ? ctx.t("result.restDay") : ctx.t("result.missing", { n: count(missing) })}
                    </span>
                    {row.teacherName ? (
                      <span className="block text-[13px] text-muted-foreground">
                        {displayName({ fullName: row.teacherName, fullNameAr: row.teacherNameAr }, ctx.locale)}
                      </span>
                    ) : null}
                    <span className="mt-1 block text-[13px] text-muted-foreground">
                      {ctx.t("dashboard.sessionFigures", { present: count(row.present), absent: count(row.absent), n: count(row.recitations) })}
                    </span>
                  </Link>
                </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
      {showRecitations ? (
        <section id="recitations-list" data-testid="recitations-list" className="scroll-mt-44">
          <ScrollIntoView />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2>{ctx.t("dashboard.recitationsTitle", { month: monthLabel })}</h2>
            <a href={base} className="text-sm text-primary">
              {ctx.t("dashboard.close")}
            </a>
          </div>
          {month.recitationList.length === 0 ? (
            <p className="text-sm text-muted-foreground">{ctx.t("dashboard.noRecitations")}</p>
          ) : (
            <ul className="grid gap-2">
              {month.recitationList.map((row) => (
                <li key={row.id} className="rounded-xl border border-border bg-card px-3 py-2.5 text-sm" data-testid="month-recitation">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <Link href={`/learners/${row.learnerId}`} className="font-semibold text-primary">
                      {displayName({ fullName: row.fullName, fullNameAr: row.fullNameAr }, ctx.locale)}
                    </Link>
                    <Link href={`/sessions?group=${row.groupId}&date=${row.date}&view=synthese`} className="text-[13px] text-muted-foreground">
                      {formatDate(row.date, ctx.locale)} · {circle({ name: row.groupName, nameAr: row.groupNameAr })}
                    </Link>
                  </span>
                  <span className="mt-1 block text-primary" dir={ctx.locale === "ar" ? "rtl" : undefined}>
                    <span className="font-medium">{kindLabel(row.kind)}</span>
                    {" : "}
                    {ctx.locale === "ar" ? (
                      <bdi dir="rtl">{formatRecitation(row.portion, recitationGrade(row.gradeFr, row.gradeAr, ctx.locale), ctx.locale)}</bdi>
                    ) : (
                      formatRecitation(row.portion, recitationGrade(row.gradeFr, row.gradeAr, ctx.locale), ctx.locale)
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      {showPresence ? (
        <section id="presence-list" data-testid="presence-list" className="scroll-mt-44">
          <ScrollIntoView />
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2>{ctx.t(showAbsents ? "dashboard.absentsTitle" : "dashboard.presenceTitle", { month: monthLabel })}</h2>
            <a href={base} className="text-sm text-primary">
              {ctx.t("dashboard.close")}
            </a>
          </div>
          <div className="mb-3 inline-flex rounded-full bg-muted p-1" data-testid="presence-view-toggle">
            {(
              [
                ["presence", `${base}&presence=1#presence-list`, ctx.t("dashboard.viewPresence"), !showAbsents],
                ["absents", `${base}&presence=1&view=absents#presence-list`, ctx.t("dashboard.viewAbsents"), showAbsents],
              ] as const
            ).map(([key, href, label, on]) => (
              <a
                key={key}
                href={href}
                aria-current={on ? "page" : undefined}
                data-testid={`presence-view-${key}`}
                className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium no-underline ${on ? "bg-card text-primary shadow-sm" : "text-muted-foreground"}`}
              >
                {label}
              </a>
            ))}
          </div>
          {showAbsents ? (
            month.absentsBySession.length === 0 ? (
              <p className="text-sm text-muted-foreground">{ctx.t("dashboard.noPresence")}</p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border bg-card" data-testid="absents-by-session">
                <Table className="w-full text-sm">
                  <TableHeader>
                    <TableRow className={head}>
                      <TableHead className="px-3 py-2 text-start font-medium">{ctx.t("dashboard.absentsDate")}</TableHead>
                      <TableHead className="px-3 py-2 text-start font-medium">{ctx.t("dashboard.circleCol")}</TableHead>
                      <TableHead className="px-3 py-2 text-start font-medium">{ctx.t("dashboard.absentsNames")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {month.absentsBySession.map((row) => (
                      <TableRow key={row.sessionId} className="border-t border-border align-top" data-testid="absents-session">
                        <TableCell className="whitespace-nowrap px-3 py-2">{formatDate(row.date, ctx.locale)}</TableCell>
                        <TableCell className="px-3 py-2">{circle({ name: row.groupName, nameAr: row.groupNameAr })}</TableCell>
                        <TableCell className="px-3 py-2">
                          {row.absents.length === 0 ? (
                            <span className="text-muted-foreground">{ctx.t("dashboard.noAbsent")}</span>
                          ) : (
                            row.absents.map((person) => displayName(person, ctx.locale)).join(", ")
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )
          ) : month.presence.length === 0 ? (
            <p className="text-sm text-muted-foreground">{ctx.t("dashboard.noPresence")}</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <Table className="w-full text-sm">
                <TableHeader>
                  <TableRow className={head}>
                    <TableHead className="px-3 py-2 text-start font-medium">{ctx.t("dashboard.learnerCol")}</TableHead>
                    <TableHead className="px-3 py-2 text-start font-medium">{ctx.t("dashboard.circleCol")}</TableHead>
                    <TableHead className="px-3 py-2 text-end font-medium">{ctx.t("dashboard.presenceCol")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {month.presence.map((row) => (
                    <TableRow key={row.learnerId} className="border-t border-border">
                      <TableCell className="px-3 py-2">
                        <Link href={`/learners/${row.learnerId}`} className="font-medium text-primary">
                          {displayName({ fullName: row.fullName, fullNameAr: row.fullNameAr }, ctx.locale)}
                        </Link>
                      </TableCell>
                      <TableCell className="px-3 py-2">{circle({ name: row.groupName, nameAr: row.groupNameAr })}</TableCell>
                      <TableCell className="px-3 py-2 text-end font-semibold" dir="ltr" data-testid="presence-ratio">
                        {row.present}/{row.total}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      ) : null}
      <section data-testid="month-circles">
        <h2 className="mb-2 sm:mb-3">{ctx.t("dashboard.circles")}</h2>
        {month.circles.length === 0 ? (
          <p className="text-sm text-muted-foreground">{ctx.t("dashboard.noCircles")}</p>
        ) : (
          // 1.5.7: on a phone the table fits the width (no forced min-width): short rows and the circle name cut
          // with « … ». 1.5.8: the column names are written out (no icons, no legend), the name column is narrower.
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <Table className="w-full table-fixed text-xs sm:table-auto sm:text-sm" data-testid="month-circles-table">
              <TableHeader>
                <TableRow className={head}>
                  <TableHead className="w-24 px-2 py-1.5 text-start font-medium sm:w-auto sm:px-3 sm:py-2">{ctx.t("dashboard.circleCol")}</TableHead>
                  {circleCols.map((key) => (
                    <TableHead key={key} className="px-0.5 py-1.5 text-center text-[11px] leading-tight font-medium break-words sm:px-3 sm:py-2 sm:text-end sm:text-sm">
                      {ctx.t(key)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {month.circles.map((row) => (
                  <TableRow key={row.id} className="border-t border-border">
                    <TableCell className="truncate px-2 py-1 sm:px-3 sm:py-2">
                      <Link href={`/groups/${row.id}`} className="font-medium text-primary" title={circle(row)}>
                        {circle(row)}
                      </Link>
                    </TableCell>
                    <TableCell className="px-1 py-1 text-center tabular-nums sm:px-3 sm:py-2 sm:text-end">{count(row.sessions)}</TableCell>
                    <TableCell className="px-1 py-1 text-center tabular-nums sm:px-3 sm:py-2 sm:text-end">{count(row.presences)}</TableCell>
                    <TableCell className="px-1 py-1 text-center tabular-nums sm:px-3 sm:py-2 sm:text-end">{count(row.recitations)}</TableCell>
                    <TableCell className="px-1 py-1 text-center tabular-nums sm:px-3 sm:py-2 sm:text-end">{count(row.absences)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="border-t-2 border-border font-semibold">
                  <TableCell className="px-2 py-1 sm:px-3 sm:py-2">{ctx.t("dashboard.total")}</TableCell>
                  <TableCell className="px-1 py-1 text-center tabular-nums sm:px-3 sm:py-2 sm:text-end">{count(month.totals.sessions)}</TableCell>
                  <TableCell className="px-1 py-1 text-center tabular-nums sm:px-3 sm:py-2 sm:text-end">{count(month.totals.presences)}</TableCell>
                  <TableCell className="px-1 py-1 text-center tabular-nums sm:px-3 sm:py-2 sm:text-end">{count(month.totals.recitations)}</TableCell>
                  <TableCell className="px-1 py-1 text-center tabular-nums sm:px-3 sm:py-2 sm:text-end">{count(month.totals.absences)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
