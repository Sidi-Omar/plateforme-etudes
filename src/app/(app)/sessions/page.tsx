import { SessionBoard } from "@/components/session-board";
import { SessionSynthesisView } from "@/components/session-synthesis";
import { sessionSynthesis } from "@/modules/quran/synthesis";
import { DataTable } from "@/components/data-table";
import Link from "next/link";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { displayName } from "@/lib/names";
import { formatHomeRevisionHizbs, groupHomeRevisions } from "@/modules/quran/home-revision";
import { sessionDateAllowed } from "@/lib/session-date";
import { allowedColumns } from "@/lib/views";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { reviewHomeRevision } from "@/server/actions/home-revisions";
import { cancelSession, deleteSession } from "@/server/actions/sessions";
import { listGroups, listSessionIndex, requireProfile, sessionSheet } from "@/server/queries";
import { loadView } from "@/server/views";

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ group?: string; date?: string; error?: string; saved?: string; home?: string; view?: string }>;
}) {
  const ctx = await requireProfile();
  const query = await searchParams;
  const groups = await listGroups();
  const opened = Boolean(query.group && groups.some((group) => group.id === query.group));
  const groupId = opened ? query.group : undefined;
  const requested = query.date && sessionDateAllowed(query.date, ctx.today.iso) ? query.date : ctx.today.iso;
  const date = requested;
  const [sessions, state] = await Promise.all([listSessionIndex(), loadView(ctx.profile, "sessions")]);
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
  return (
    <div>
      <PageHeader title={ctx.t("session.title")} hint={ctx.t("session.listHint")} />
      <ErrorNote code={query.error} t={ctx.t} />
      <DataTable
        screen="sessions"
        path="/sessions"
        columns={allowedColumns("sessions", ctx.profile.role).map((column) => ({ id: column.id, label: ctx.t(`view.col.${column.id}`) }))}
        visible={visible}
        sortKey={state.sortKey}
        sortDir={state.sortDir}
        pageSize={state.pageSize}
        views={state.views}
        filterValues={state.filters}
        filters={[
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
        rows={sessions.map((session) => ({
          id: session.id,
          href: `/sessions?group=${session.groupId}&date=${session.date}&view=synthese`,
          match: { group: session.groupId, status: session.cancelled ? "cancelled" : "open" },
          icons: [
            { href: `/sessions?group=${session.groupId}&date=${session.date}&view=synthese`, label: ctx.t("common.view"), kind: "view" as const },
          ],
          cells: {
            date: session.date,
            group: displayName({ name: session.groupName, nameAr: session.groupNameAr }, ctx.locale),
            teacher: session.teacherName
              ? displayName({ fullName: session.teacherName, fullNameAr: session.teacherNameAr }, ctx.locale)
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
      {query.home ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("home.reviewed")}</p> : null}
      {roster.pendingHome.length > 0 ? (
        <section className="mb-6 grid gap-3">
          <h2 className="font-semibold">{ctx.t("home.pendingTitle")}</h2>
          {groupHomeRevisions(
            roster.pendingHome.map((item) => ({
              id: item.id,
              learnerId: item.learnerId,
              on: item.on,
              createdAt: item.createdAt,
              hizb: item.hizb,
              note: item.note ?? null,
              status: "pending",
            })),
          ).map((batch) => {
            const first = roster.pendingHome.find((item) => item.id === batch.ids[0])!;
            const label = formatHomeRevisionHizbs(batch.hizbs, ctx.locale);
            const known = batch.ids.every((id) => roster.pendingHome.find((item) => item.id === id)?.known);
            return (
            <article key={batch.ids.join("-")} className="card-edu p-4 text-sm">
              <p className="font-medium">{displayName(first, ctx.locale)}</p>
              <p className="mt-1 text-muted-foreground">
                {first.on} · {ctx.locale === "ar" ? <bdi dir="rtl">{label}</bdi> : label} · {ctx.t(known ? "home.known" : "home.review")} · {ctx.t("home.mark")}
              </p>
              {batch.note ? <p className="mt-0.5 text-muted-foreground">{batch.note}</p> : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {(["confirm", "correct", "reject"] as const).map((decision) => (
                <form key={decision} action={reviewHomeRevision}>
                  {batch.ids.map((id) => (
                    <input key={id} type="hidden" name="id" value={id} />
                  ))}
                  <input type="hidden" name="group_id" value={groupId} />
                  <input type="hidden" name="date" value={date} />
                  <input type="hidden" name="decision" value={decision} />
                  <button
                    className={decision === "confirm"
                      ? "min-h-11 rounded-md bg-primary px-3 text-sm text-primary-foreground"
                      : "min-h-11 rounded-md border border-border px-3 text-sm"}
                    type="submit"
                  >
                    {ctx.t(decision === "confirm" ? "home.confirm" : decision === "correct" ? "home.correct" : "home.reject")}
                  </button>
                </form>
                ))}
              </div>
            </article>
            );
          })}
        </section>
      ) : null}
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
          <SessionBoard groupId={groupId} date={date} learners={roster.learners} />
        )
      ) : null}
    </>
  );
}
