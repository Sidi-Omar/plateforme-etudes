import { SessionBoard } from "@/components/session-board";
import { SessionSynthesisView } from "@/components/session-synthesis";
import { sessionSynthesis } from "@/modules/quran/synthesis";
import { DataTable } from "@/components/data-table";
import Link from "next/link";
import type { ReactNode } from "react";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { displayName } from "@/lib/names";
import { sessionDateAllowed } from "@/lib/session-date";
import { allowedColumns } from "@/lib/views";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { cancelSession, deleteSession } from "@/server/actions/sessions";
import { listGroups, listSessionIndex, requireProfile, sessionPlanFor, sessionSheet } from "@/server/queries";
import { FoldList, PendingSessions, SessionRecap, SessionResultList, type RecapRow } from "@/components/proposed-sessions";
import { CompletionWizard } from "@/components/completion-wizard";
import { learnerAnswered, resultTone, sessionTone } from "@/lib/core/session-result";
import { SessionPlanFilters } from "@/components/session-plan-filters";
import { loadView } from "@/server/views";

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<{
    group?: string;
    date?: string;
    error?: string;
    saved?: string;
    home?: string;
    view?: string;
    month?: string;
    circle?: string;
    teacher?: string;
    by?: string;
    state?: string;
  }>;
}) {
  const ctx = await requireProfile();
  const query = await searchParams;
  const groups = await listGroups();
  const opened = Boolean(query.group && groups.some((group) => group.id === query.group));
  const groupId = opened ? query.group : undefined;
  const requested = query.date && sessionDateAllowed(query.date, ctx.today.iso) ? query.date : ctx.today.iso;
  const date = requested;
  const month =
    query.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(query.month) && query.month <= ctx.today.iso.slice(0, 7)
      ? query.month
      : ctx.today.iso.slice(0, 7);
  const planRole = ctx.profile.role === "center_admin" || ctx.profile.role === "teacher";
  const [sessions, state] = await Promise.all([
    query.group ? Promise.resolve([]) : listSessionIndex(planRole ? month : undefined),
    loadView(ctx.profile, "sessions"),
  ]);
  const manager = ctx.profile.role === "center_admin" || ctx.profile.role === "super_admin";
  const visible = manager && !state.columns.includes("teacher") ? [...state.columns, "teacher"] : state.columns;
  const roster = groupId ? await sessionSheet(groupId, date) : null;
  const circle = groups.find((group) => group.id === groupId);
  const circleName = circle ? displayName({ name: circle.name, nameAr: circle.nameAr }, ctx.locale) : "";
  const dayTitle = ctx.t("session.dayTitle", { date: date.split("-").reverse().join("/") });
  const sheetHref = `/sessions?group=${groupId}&date=${date}`;
  // 1.2.3: a session row opens its synthesis (four lists).
  if (roster && groupId && query.view === "synthese") {
    return (
      <div>
        <PageHeader
          title={
            <Link href={sheetHref} data-testid="session-title" title={ctx.t("synth.open")}>
              {dayTitle}
            </Link>
          }
          hint={circleName}
        />
        <ErrorNote code={query.error} t={ctx.t} />
        {roster.session?.cancelled ? (
          <p className="mb-4 text-sm text-muted-foreground">{ctx.t("life.cancelled", { reason: roster.session.cancelReason ?? "" })}</p>
        ) : null}
        <SessionSynthesisView synthesis={sessionSynthesis(roster.learners, roster.grades, ctx.locale, { cancelled: roster.session?.cancelled })} />
      </div>
    );
  }
  // 1.2.3: the session itself (after « Nouvelle séance »): only the circle members, no new-session form, no list of old sessions.
  if (roster && groupId) {
    return (
      <div>
        <PageHeader title={<span data-testid="session-title">{dayTitle}</span>} hint={circleName} />
        <ErrorNote code={query.error} t={ctx.t} />
        <SessionDay ctx={ctx} roster={roster} groupId={groupId} date={date} query={query} />
      </div>
    );
  }
  // 1.6.1: the month plan. Teacher: « Pas faites » then « Faites » for their circles. Director: a recap by circle or
  // by teacher first; a row opens the same two lists for that circle or teacher.
  const plan = await sessionPlanFor(month, ctx.today.iso);
  const director = ctx.profile.role === "center_admin";
  const by = query.by === "teacher" ? "teacher" : "circle";
  const teacherKey = (id: string | null) => id ?? "none";
  const inScope = (circle: { id: string; teacherId: string | null }) =>
    (!query.circle || circle.id === query.circle) && (!query.teacher || teacherKey(circle.teacherId) === query.teacher);
  const scoped = plan ? plan.circles.filter(inScope) : [];
  const scopedIds = new Set(scoped.map((circle) => circle.id));
  const showRecap = Boolean(plan && director && !query.circle && !query.teacher);
  const stateFilter = ["missing", "empty", "held", "incomplete", "cancelled"].includes(query.state ?? "")
    ? (query.state as string)
    : "";
  const pendingCircles = scoped.map((circle) => ({
    ...circle,
    lines: circle.lines.filter((line) => !stateFilter || line.state === stateFilter),
  }));
  const pendingCount = pendingCircles.reduce((sum, circle) => sum + circle.lines.length, 0);
  const doneSessions = sessions.filter(
    (session) =>
      session.date.startsWith(month) &&
      (session.held || session.cancelled) &&
      (!plan || scopedIds.has(session.groupId)) &&
      (!stateFilter ||
        (stateFilter === "held"
          ? session.held && !session.cancelled
          : stateFilter === "incomplete"
            ? ["partial", "none"].includes(sessionTone(session))
            : stateFilter === "cancelled"
            ? session.cancelled
            : false)),
  );
  const listSessions = plan ? doneSessions : sessions;
  const circleLabel = (row: { name: string; nameAr: string | null }) =>
    displayName({ name: row.name, nameAr: row.nameAr }, ctx.locale);
  const teacherLabel = (row: { teacherName: string | null; teacherNameAr: string | null }) =>
    row.teacherName
      ? displayName({ fullName: row.teacherName, fullNameAr: row.teacherNameAr }, ctx.locale)
      : ctx.t("plan.noTeacher");
  // 1.6.2: per circle, the held sessions of the month, those complete, and the learners' totals.
  const resultsByCircle = new Map<string, { held: number; complete: number; present: number; newLearners: number; revisionLearners: number }>();
  for (const session of sessions) {
    if (!session.date.startsWith(month) || session.cancelled || !session.held || session.restDay) continue;
    const row = resultsByCircle.get(session.groupId) ?? { held: 0, complete: 0, present: 0, newLearners: 0, revisionLearners: 0 };
    row.held += 1;
    if (resultTone(session.result) === "complete") row.complete += 1;
    row.present += session.result.present;
    row.newLearners += session.result.newLearners;
    row.revisionLearners += session.result.revisionLearners;
    resultsByCircle.set(session.groupId, row);
  }
  const resultsOf = (id: string) =>
    resultsByCircle.get(id) ?? { held: 0, complete: 0, present: 0, newLearners: 0, revisionLearners: 0 };
  const recapRows: RecapRow[] = [];
  if (plan && showRecap) {
    if (by === "circle") {
      for (const circle of plan.circles)
        recapRows.push({
          key: circle.id,
          href: `/sessions?month=${month}&circle=${circle.id}`,
          label: circleLabel(circle),
          planned: circle.planned,
          done: circle.done,
          ...resultsOf(circle.id),
        });
    } else {
      const byTeacher = new Map<string, RecapRow>();
      for (const circle of plan.circles) {
        const key = teacherKey(circle.teacherId);
        const row = byTeacher.get(key) ?? {
          key,
          href: `/sessions?month=${month}&teacher=${key}`,
          label: teacherLabel(circle),
          planned: 0,
          done: 0,
          held: 0,
          complete: 0,
          present: 0,
          newLearners: 0,
          revisionLearners: 0,
        };
        const results = resultsOf(circle.id);
        row.planned += circle.planned;
        row.done += circle.done;
        row.held += results.held;
        row.complete += results.complete;
        row.present += results.present;
        row.newLearners += results.newLearners;
        row.revisionLearners += results.revisionLearners;
        byTeacher.set(key, row);
      }
      recapRows.push(...[...byTeacher.values()].sort((a, b) => a.label.localeCompare(b.label, ctx.locale)));
    }
  }
  const scopeTitle = query.circle
    ? circleLabel(scoped[0] ?? { name: "", nameAr: null })
    : query.teacher && scoped[0]
      ? teacherLabel(scoped[0])
      : "";
  const tab = (value: "circle" | "teacher", label: string) => (
    <Link
      href={`/sessions?month=${month}&by=${value}`}
      className={`rounded-md px-3 py-1 text-sm ${by === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
      data-testid={`plan-tab-${value}`}
      aria-current={by === value ? "page" : undefined}
    >
      {label}
    </Link>
  );
  return (
    <div>
      <PageHeader title={ctx.t("session.title")} hint={scopeTitle || ctx.t("session.listHint")} />
      <ErrorNote code={query.error} t={ctx.t} />
      {plan ? (
        <SessionPlanFilters
          month={month}
          maxMonth={ctx.today.iso.slice(0, 7)}
          monthLabel={ctx.t("dashboard.month")}
          circle={query.circle ?? ""}
          circleLabel={ctx.t("group.title")}
          allCircles={ctx.t("plan.allCircles")}
          circles={
            showRecap
              ? []
              : plan.circles
                  .filter((circle) => !query.teacher || teacherKey(circle.teacherId) === query.teacher)
                  .map((circle) => ({
                    id: circle.id,
                    name: circleLabel(circle),
                  }))
          }
          state={stateFilter}
          stateLabel={ctx.t("common.status")}
          states={
            showRecap
              ? []
              : [
                  { value: "", label: ctx.t("plan.allStates") },
                  { value: "missing", label: ctx.t("proposed.missing") },
                  { value: "empty", label: ctx.t("proposed.empty") },
                  { value: "held", label: ctx.t("session.statusHeld") },
                  { value: "incomplete", label: ctx.t("plan.incomplete") },
                  {
                    value: "cancelled",
                    label: ctx.t("session.statusCancelled"),
                  },
                ]
          }
          keep={{
            ...(query.teacher ? { teacher: query.teacher } : {}),
            ...(showRecap ? { by } : {}),
          }}
        />
      ) : null}
      {plan && showRecap ? (
        <>
          <div className="mb-2 inline-flex gap-1 rounded-lg border border-border bg-card p-1" data-testid="plan-tabs">
            {tab("circle", ctx.t("plan.byCircle"))}
            {tab("teacher", ctx.t("plan.byTeacher"))}
          </div>
          <SessionRecap rows={recapRows} t={ctx.t} />
        </>
      ) : null}
      {plan && !showRecap && (!stateFilter || stateFilter === "missing" || stateFilter === "empty") ? (
        <FoldList title={ctx.t("plan.pendingTitle")} count={pendingCount} open testId="plan-pending">
          <PendingSessions
            circles={pendingCircles}
            withoutSchedule={stateFilter ? [] : plan.withoutSchedule.filter((row) => scopedIds.has(row.id))}
            locale={ctx.locale}
            t={ctx.t}
          />
        </FoldList>
      ) : null}
      {!showRecap && (!plan || !stateFilter || stateFilter === "held" || stateFilter === "incomplete" || stateFilter === "cancelled") ? (
        <Wrap
          plan={Boolean(plan)}
          title={ctx.t("plan.doneTitle")}
          count={listSessions.length}
          open={!plan || Boolean(stateFilter)}
        >
          {plan ? (
            <SessionResultList
              rows={listSessions.map((session) => ({
                id: session.id,
                groupId: session.groupId,
                date: session.date,
                circle: displayName({ name: session.groupName, nameAr: session.groupNameAr }, ctx.locale),
                cancelled: session.cancelled,
                restDay: session.restDay,
                result: session.result,
              }))}
              showCircle={!query.circle}
              locale={ctx.locale}
              t={ctx.t}
            />
          ) : (
          <DataTable
            screen="sessions"
            path="/sessions"
            columns={allowedColumns("sessions", ctx.profile.role).map((column) => ({
              id: column.id,
              label: ctx.t(`view.col.${column.id}`),
            }))}
            visible={visible}
            sortKey={state.sortKey}
            sortDir={state.sortDir}
            pageSize={state.pageSize}
            views={state.views}
            filterValues={plan ? {} : state.filters}
            filters={plan ? [] : [
              {
                id: "group",
                label: ctx.t("group.title"),
                options: groups.map((group) => ({
                  value: group.id,
                  label: displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale),
                })),
              },
              {
                id: "status",
                label: ctx.t("common.status"),
                options: [
                  { value: "open", label: ctx.t("teacher.active") },
                  { value: "cancelled", label: ctx.t("life.archived") },
                ],
              },
            ]}
            rows={listSessions.map((session) => ({
              id: session.id,
              href: `/sessions?group=${session.groupId}&date=${session.date}&view=synthese`,
              match: {
                group: session.groupId,
                status: session.cancelled ? "cancelled" : "open",
              },
              icons: [
                {
                  href: `/sessions?group=${session.groupId}&date=${session.date}&view=synthese`,
                  label: ctx.t("common.view"),
                  kind: "view" as const,
                },
              ],
              cells: {
                date: session.date,
                group: displayName({ name: session.groupName, nameAr: session.groupNameAr }, ctx.locale),
                teacher: session.teacherName
                  ? displayName(
                      {
                        fullName: session.teacherName,
                        fullNameAr: session.teacherNameAr,
                      },
                      ctx.locale,
                    )
                  : "",
                marks: String(session.marks),
                status: session.cancelled
                  ? ctx.t("session.statusCancelled")
                  : session.held
                    ? ctx.t("session.statusHeld")
                    : ctx.t("session.statusOpen"),
              },
            }))}
          />
          )}
        </Wrap>
      ) : null}
      {groups.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("session.emptyGroups")}</p> : null}
      {groups.length > 0 ? (
        <form className="mt-4 mb-6 grid gap-3 card-edu p-4 sm:grid-cols-[1fr_auto_auto]" method="get">
          <Select name="group" defaultValue={groupId ?? groups[0]?.id}>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)}
              </option>
            ))}
          </Select>
          <Input name="date" type="date" dir="ltr" max={ctx.today.iso} defaultValue={date} required />
          <Button type="submit">{ctx.t("session.new")}</Button>
        </form>
      ) : null}
    </div>
  );
}

/** 1.6.1: « Faites » is a foldable list when the month plan is shown; other roles keep the plain table. */
function Wrap({
  plan,
  title,
  count,
  open,
  children,
}: {
  plan: boolean;
  title: string;
  count: number;
  open: boolean;
  children: ReactNode;
}) {
  if (!plan) return <>{children}</>;
  return (
    <FoldList title={title} count={count} open={open} testId="plan-done">
      {children}
    </FoldList>
  );
}

type Ctx = Awaited<ReturnType<typeof requireProfile>>;
type Roster = NonNullable<Awaited<ReturnType<typeof sessionSheet>>>;

function SessionDay({
  ctx,
  roster,
  groupId,
  date,
  query,
}: {
  ctx: Ctx;
  roster: Roster;
  groupId: string;
  date: string;
  query: { saved?: string; home?: string };
}) {
  return (
    <>
      <p className="mb-4 text-sm text-muted-foreground">{ctx.t("session.boardHint")}</p>
      {query.saved ? <p className="mb-4 mt-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("sheet.saved")}</p> : null}
      {roster.session ? (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {roster.session.cancelled ? (
            <p className="text-sm text-muted-foreground">{ctx.t("life.cancelled", { reason: roster.session.cancelReason ?? "" })}</p>
          ) : null}
          {roster.session.hasHistory ? (
            <ConfirmSubmit
              action={cancelSession}
              fields={{
                id: roster.session.id,
                group_id: groupId,
                date,
                restore: roster.session.cancelled ? "1" : "0",
              }}
              label={roster.session.cancelled ? ctx.t("life.restore") : ctx.t("life.cancelItem")}
              title={ctx.t("life.confirmTitle")}
              body={ctx.t("life.confirmBody")}
              reasonLabel={roster.session.cancelled ? undefined : ctx.t("life.reason")}
              pending={ctx.t("common.saving")}
              cancelLabel={ctx.t("common.cancel")}
            />
          ) : (
            <ConfirmSubmit
              action={deleteSession}
              fields={{ id: roster.session.id, group_id: groupId, date }}
              label={ctx.t("common.delete")}
              title={ctx.t("life.confirmTitle")}
              body={ctx.t("life.deleteEmpty")}
              pending={ctx.t("common.saving")}
              cancelLabel={ctx.t("common.cancel")}
              variant="destructive"
            />
          )}
        </div>
      ) : null}
      {!roster.session?.cancelled ? (
        roster.learners.length === 0 ? (
          <p className="text-sm text-muted-foreground">{ctx.t("session.noLearners")}</p>
        ) : (
          <>
            {/* 1.6.2: learners whose answer is still missing come first, one question at a time.
                1.6.5: not on a rest day of the centre. */}
            {roster.restDay ? (
              <p className="mb-4 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground" data-testid="rest-day-note">
                {ctx.t("result.restDayNote")}
              </p>
            ) : null}
            <CompletionWizard
              groupId={groupId}
              date={date}
              learners={(roster.restDay ? [] : roster.learners)
                .filter(
                  (learner) =>
                    !learner.pendingJoin &&
                    !learnerAnswered({
                      attendance: learner.attendance,
                      recitations: learner.todayCount,
                      noRecitation: learner.noRecitation,
                    }),
                )
                .map((learner) => ({ id: learner.id, fullName: learner.fullName, fullNameAr: learner.fullNameAr }))}
            />
            <SessionBoard groupId={groupId} date={date} learners={roster.learners} />
          </>
        )
      ) : null}
    </>
  );
}
