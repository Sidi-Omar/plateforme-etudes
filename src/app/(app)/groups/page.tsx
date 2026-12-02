import Link from "next/link";
import { deleteGroup } from "@/server/actions/groups";
import { DataTable } from "@/components/data-table";
import { PageHeader, PrimaryLink } from "@/components/ui-bits";
import { displayName } from "@/lib/names";
import { allowedColumns } from "@/lib/views";
import { canManage, canWriteDirectory, listGroups, requireProfile } from "@/server/queries";
import { loadCircleStats } from "@/server/stats-queries";
import { parseStatsPeriod } from "@/lib/core/stats";
import { GroupStatsPanel } from "@/components/group-stats-panel";
import { loadView } from "@/server/views";

export default async function GroupsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; teacher?: string }>;
}) {
  const ctx = await requireProfile();
  const query = await searchParams;
  const period = parseStatsPeriod(query.period);
  const teacherId = /^[0-9a-f-]{36}$/i.test(query.teacher ?? "") ? query.teacher! : undefined;
  const manageStats = canManage(ctx.profile.role);
  const [groups, state, stats] = await Promise.all([
    listGroups(),
    loadView(ctx.profile, "groups"),
    ctx.profile.role === "teacher" || manageStats ? loadCircleStats({ period, teacherId }) : Promise.resolve(null),
  ]);
  const manage = canManage(ctx.profile.role);
  const write = canWriteDirectory(ctx.profile.role);
  const columns = allowedColumns("groups", ctx.profile.role).map((column) => ({
    id: column.id,
    label: ctx.t(`view.col.${column.id}`),
  }));
  if (ctx.profile.role === "teacher") {
    const mine = groups.filter((group) => group.active && group.teacherId === ctx.profile.id);
    return (
      <div>
        <PageHeader title={ctx.t("group.title")} />
        {stats ? <GroupStatsPanel stats={stats} role="teacher" locale={ctx.locale} t={ctx.t} /> : null}
        {mine.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("session.emptyGroups")}</p> : null}
        <ul className="grid gap-2" data-testid="teacher-circles">
          {mine.map((group) => (
            <li key={group.id}>
              <Link href={`/groups/${group.id}`} className="surface block card-edu px-4 py-3 no-underline hover:bg-accent">
                <span className="block font-semibold text-foreground">{displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)}</span>
                <span className="block text-sm text-muted-foreground">
                  {[
                    ctx.t("group.count", { count: group.memberCount }),
                    group.slots.map((slot) => `${ctx.t(`weekday.${slot.weekday}`)} ${slot.start}–${slot.end}`).join(" · "),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const visible = manage && columns.some((column) => column.id === "teacher") && !state.columns.includes("teacher")
    ? [...state.columns, "teacher"]
    : state.columns;
  return (
    <div>
      <PageHeader
        title={ctx.t("group.title")}
        action={
          write ? (
            <PrimaryLink href="/groups/new">{ctx.t("group.new")}</PrimaryLink>
          ) : null
        }
      />
      {write ? null : <p className="mb-4 text-sm text-muted-foreground">{ctx.t("group.readOnly")}</p>}
      {stats ? <GroupStatsPanel stats={stats} role="director" locale={ctx.locale} t={ctx.t} /> : null}
      <DataTable
        screen="groups"
        path="/groups"
        columns={columns}
        visible={visible}
        sortKey={state.sortKey}
        sortDir={state.sortDir}
        pageSize={state.pageSize}
        views={state.views}
        filterValues={state.filters}
        filters={[
          {
            id: "status",
            label: ctx.t("common.status"),
            options: [
              { value: "active", label: ctx.t("teacher.active") },
              { value: "inactive", label: ctx.t("group.inactive") },
            ],
          },
        ]}
        rows={groups.map((group) => ({
          id: group.id,
          href: `/groups/${group.id}`,
          match: { status: group.active ? "active" : "inactive" },
          icons: write
            ? [
                { href: `/groups/${group.id}`, label: ctx.t("common.view"), kind: "view" as const },
                { href: `/groups/${group.id}?tab=settings`, label: ctx.t("common.edit"), kind: "edit" as const },
                {
                  label: ctx.t("common.delete"),
                  kind: "delete" as const,
                  confirm: {
                    action: deleteGroup,
                    fields: { id: group.id },
                    title: ctx.t("life.confirmTitle"),
                    body: ctx.t("life.deleteEmpty"),
                    pending: ctx.t("common.saving"),
                    cancelLabel: ctx.t("common.cancel"),
                  },
                },
              ]
            : undefined,
          cells: {
            name: displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale),
            teacher: group.teacherName
              ? displayName({ fullName: group.teacherName, fullNameAr: group.teacherNameAr }, ctx.locale)
              : ctx.t("group.unassigned"),
            members: String(group.memberCount),
            level: group.level ?? "",
            schedule: group.slots.map((slot) => `${ctx.t(`weekday.${slot.weekday}`)} ${slot.start}–${slot.end}`).join(" · "),
            status: group.active ? ctx.t("teacher.active") : ctx.t("group.inactive"),
          },
        }))}
      />
    </div>
  );
}
