import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionsMenu } from "@/components/actions-menu";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { RowActions } from "@/components/row-actions";
import { GroupForm } from "@/components/group-form";
import { RecordTabs } from "@/components/record-tabs";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { displayName } from "@/lib/names";
import { allowedTabs, resolveTab } from "@/lib/views";
import { addMember, deleteGroup, removeMember, setGroupActive } from "@/server/actions/groups";
import { openTodaySession } from "@/server/actions/sessions";
import { plannedPerWeek } from "@/lib/schedule";
import { canManage, canWriteDirectory, circleMemberStats, circlePlans, circlePresence, getGroup, listLearners, listSessionIndex, listTeachers, requireProfile } from "@/server/queries";
import { Input } from "@/components/ui/input";

export default async function GroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; tab?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const ctx = await requireProfile();
  const group = await getGroup(id);
  if (!group) notFound();
  const manage = canManage(ctx.profile.role);
  const write = canWriteDirectory(ctx.profile.role);
  const tab = resolveTab("group", ctx.profile.role, query.tab);
  const tabs = allowedTabs("group", ctx.profile.role).map((item) => ({
    id: item.id,
    label: ctx.t(`view.tab.${item.id}`),
    href: `/groups/${group.id}?tab=${item.id}`,
  }));
  const learners = tab === "members" ? await listLearners() : [];
  const memberIds = learners.filter((learner) => learner.groups.some((item) => item.id === group.id)).map((learner) => learner.id);
  const stats = tab === "members" ? await circleMemberStats(memberIds) : new Map();
  const presence = tab === "members" ? await circlePresence(group.id, ctx.today.iso.slice(0, 7)) : new Map<string, { present: number; total: number }>();
  const teacher = ctx.profile.role === "teacher";
  const teachers = tab === "settings" && manage ? await listTeachers() : [];
  const sessions = tab === "sessions" ? (await listSessionIndex()).filter((session) => session.groupId === group.id) : [];
  const members = learners.filter((learner) => learner.groups.some((item) => item.id === group.id));
  const candidates = learners.filter((learner) => !members.some((member) => member.id === learner.id) && learner.status === "active");
  const plan = (await circlePlans([group.id])).get(group.id);
  const rhythm = plan
    ? ctx.t("config.rhythm", {
        label: plan.perWeek == null ? ctx.t("config.daily") : ctx.t("config.perWeek", { n: plannedPerWeek(plan.perWeek, plan.restWeekdays) }),
      })
    : "";
  const schedule = [group.slots.map((slot) => `${ctx.t(`weekday.${slot.weekday}`)} ${slot.start}–${slot.end}`).join(" · "), rhythm]
    .filter(Boolean)
    .join(" · ");
  return (
    <div>
      <PageHeader
        title={displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)}
        hint={schedule || ctx.t("common.none")}
        action={
          <Link href={`/reports/group/${group.id}`} className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
            {ctx.t("report.open")}
          </Link>
        }
      />
      <ErrorNote code={query.error} t={ctx.t} />
      <RecordTabs tabs={tabs} current={tab} />
      {teacher && (tab === "members" || tab === "sessions") ? (
        <form action={openTodaySession} className="mb-4" data-testid="today-session">
          <input type="hidden" name="group_id" value={group.id} />
          <SubmitButton label={ctx.t("group.today")} pendingLabel={ctx.t("common.saving")} />
        </form>
      ) : null}
      {!teacher && (tab === "members" || tab === "sessions") ? (
        <form className="mb-4 flex flex-wrap items-end gap-2" method="get" action="/sessions" data-testid="new-session">
          <input type="hidden" name="group" value={group.id} />
          <Input name="date" type="date" dir="ltr" max={ctx.today.iso} defaultValue={ctx.today.iso} required />
          <Button type="submit">{ctx.t("session.new")}</Button>
        </form>
      ) : null}
      {tab === "members" ? (
        <div data-testid="circle-roster">
          {members.length === 0 ? <p className="surface card-edu text-sm text-muted-foreground">{ctx.t("group.noMembers")}</p> : null}
          <ul className="grid gap-2">
            {members.map((learner) => {
              const fact = stats.get(learner.id);
              const days = presence.get(learner.id);
              return (
              <li key={learner.id} className="surface flex items-center justify-between gap-3 card-edu px-3 py-2">
                {/* 1.6.12: the name opens the learner file, like everywhere; recording the session has its own button. */}
                <Link href={`/learners/${learner.id}`} className="min-w-0">
                  <span className="block font-medium">{displayName(learner, ctx.locale)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {ctx.t("session.hizbCount", { n: learner.level.hizbs })}
                    {" · "}
                    {fact?.last ? ctx.t("group.lastRecitation", { date: fact.last }) : ctx.t("group.noRecitation")}
                    {" · "}
                    {ctx.t("group.presence", { value: days ? `${days.present}/${days.total}` : ctx.t("common.none") })}
                  </span>
                </Link>
                <Link
                  href={`/sessions/learner?group=${group.id}&date=${ctx.today.iso}&learner=${learner.id}`}
                  className="inline-flex h-8 shrink-0 items-center rounded-lg bg-primary/10 px-2.5 text-xs font-medium text-primary no-underline"
                  data-testid="roster-record"
                >
                  {ctx.t("group.recordSession")}
                </Link>
                {write ? (
                  <RowActions
                    icons={[
                      { href: `/learners/${learner.id}`, label: ctx.t("common.view"), kind: "view" },
                      { href: `/learners/${learner.id}/edit`, label: ctx.t("common.edit"), kind: "edit" },
                      {
                        label: ctx.t("group.removeMember"),
                        kind: "delete",
                        confirm: {
                          action: removeMember,
                          fields: { group_id: group.id, learner_id: learner.id },
                          title: ctx.t("life.confirmTitle"),
                          body: ctx.t("group.removeConfirm", { name: displayName(learner, ctx.locale) }),
                          pending: ctx.t("common.saving"),
                          cancelLabel: ctx.t("common.cancel"),
                        },
                      },
                    ]}
                  />
                ) : null}
              </li>
              );
            })}
          </ul>
          {write && candidates.length > 0 ? (
            <form action={addMember} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
              <input type="hidden" name="group_id" value={group.id} />
              <Select name="learner_id" defaultValue={candidates[0].id}>
                {candidates.map((learner) => (
                  <option key={learner.id} value={learner.id}>
                    {displayName(learner, ctx.locale)}
                  </option>
                ))}
              </Select>
              <SubmitButton label={ctx.t("group.addMember")} pendingLabel={ctx.t("common.saving")} variant="secondary" />
            </form>
          ) : null}
          {write ? <p className="mt-2 text-sm text-muted-foreground">{ctx.t("group.moveHint")}</p> : null}
        </div>
      ) : null}
      {tab === "sessions" ? (
        sessions.length === 0 ? (
          <p className="surface card-edu text-sm text-muted-foreground">{ctx.t("view.empty")}</p>
        ) : (
          <ul className="grid gap-2">
            {sessions.map((session) => (
              <li key={session.id}>
                <Link href={`/sessions?group=${group.id}&date=${session.date}&view=synthese`} className="surface block card-edu">
                  <span className="font-medium" dir="ltr">{session.date}</span>
                  <span className="ms-2 text-sm text-muted-foreground">
                    {manage && session.teacherName
                      ? `${displayName({ fullName: session.teacherName, fullNameAr: session.teacherNameAr }, ctx.locale)} · `
                      : ""}
                    {session.cancelled ? ctx.t("life.archived") : ctx.t("teacher.active")} · {session.marks}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}
      {tab === "settings" && write ? (
        <div className="grid max-w-xl gap-4">
          <div className="surface card-edu">
            <GroupForm group={group} teachers={teachers} />
          </div>
          <ActionsMenu label={ctx.t("chrome.more")}>
            <ConfirmSubmit
              action={setGroupActive}
              fields={{ id: group.id, active: group.active ? "false" : "true" }}
              label={group.active ? ctx.t("life.archive") : ctx.t("life.restore")}
              title={ctx.t("life.confirmTitle")}
              body={ctx.t("life.confirmBody")}
              reasonLabel={group.active ? ctx.t("life.reason") : undefined}
              pending={ctx.t("common.saving")}
              cancelLabel={ctx.t("common.cancel")}
              variant={group.active ? "destructive" : "default"}
            />
            <ConfirmSubmit
              action={deleteGroup}
              fields={{ id: group.id }}
              label={ctx.t("common.delete")}
              title={ctx.t("life.confirmTitle")}
              body={ctx.t("life.deleteEmpty")}
              pending={ctx.t("common.saving")}
              cancelLabel={ctx.t("common.cancel")}
              variant="destructive"
            />
          </ActionsMenu>
        </div>
      ) : null}
    </div>
  );
}
