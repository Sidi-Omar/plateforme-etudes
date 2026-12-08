import Link from "next/link";
import { deleteGroup } from "@/server/actions/groups";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/ui-bits";
import { Eye } from "lucide-react";
import { CompactNewLink, SummaryStrip } from "@/components/compact-bits";
import { PrintButton } from "@/components/print-button";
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
        {/* 1.6.8: same two-line cards as the learners list. */}
        <ul className="grid gap-1.5" data-testid="teacher-circles">
          {mine.map((group) => (
            <li key={group.id}>
              <Link href={`/groups/${group.id}`} className="block rounded-xl border border-border bg-card px-3 py-2 text-sm no-underline hover:bg-accent">
                <span className="flex items-center gap-1">
                  <span className="min-w-0 flex-1 truncate font-semibold text-foreground">{displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)}</span>
                  <span className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card text-foreground" aria-hidden>
                    <Eye className="size-4" />
                  </span>
                </span>
                <span className="mt-1 flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
                  <span className="min-w-0 truncate">
                    {group.slots.map((slot) => `${ctx.t(`weekday.${slot.weekday}`)} ${slot.start}–${slot.end}`).join(" · ")}
                  </span>
                  <span className="shrink-0 font-medium text-foreground">{ctx.t("group.count", { count: group.memberCount })}</span>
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
  // 1.6.8: compact list like the learners: tools, green strip, teacher chips, status / sort, two-line cards.
  const teacherName = (group: (typeof groups)[number]) =>
    group.teacherName ? displayName({ fullName: group.teacherName, fullNameAr: group.teacherNameAr }, ctx.locale) : ctx.t("group.unassigned");
  const teacherChips = new Map<string, { label: string; count: number }>();
  for (const group of groups) {
    const key = group.teacherId ?? "none";
    const entry = teacherChips.get(key) ?? { label: teacherName(group), count: 0 };
    entry.count += 1;
    teacherChips.set(key, entry);
  }
  const activeGroups = groups.filter((group) => group.active);
  return (
    <div>
      <h1 className="sr-only">{ctx.t("group.title")}</h1>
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
          {
            id: "teacher",
            label: ctx.t("view.col.teacher"),
            options: [...teacherChips].map(([value, entry]) => ({ value, label: entry.label })),
          },
        ]}
        compact
        sortOptions={["name", "teacher", "members"].map((id) => ({ id, label: ctx.t(`view.col.${id}`) }))}
        toolbar={
          <>
            <PrintButton label={ctx.t("common.print")} iconOnly />
            {write ? <CompactNewLink href="/groups/new" label={ctx.t("group.new")} short={ctx.t("common.new")} /> : null}
          </>
        }
        summary={
          <SummaryStrip
            testId="group-summary"
            items={[
              { testId: "groups-total", value: String(groups.length), label: ctx.t("group.statTotalShort") },
              { testId: "groups-active", value: String(activeGroups.length), label: ctx.t("group.statActiveShort") },
              {
                testId: "groups-learners",
                value: String(activeGroups.reduce((sum, group) => sum + group.memberCount, 0)),
                label: ctx.t("group.statLearnersShort"),
              },
            ]}
          />
        }
        chips={{
          filterId: "teacher",
          label: ctx.t("view.col.teacher"),
          allLabel: ctx.t("common.all"),
          allCount: groups.length,
          options: [...teacherChips].map(([value, entry]) => ({ value, label: entry.label, count: entry.count })),
        }}
        compactCard={{ sub: "teacher", meta: "membersLabel" }}
        rows={groups.map((group) => ({
          id: group.id,
          href: `/groups/${group.id}`,
          match: { status: group.active ? "active" : "inactive", teacher: group.teacherId ?? "none" },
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
            teacher: teacherName(group),
            members: String(group.memberCount),
            membersLabel: ctx.t("group.count", { count: group.memberCount }),
            level: group.level ?? "",
            schedule: group.slots.map((slot) => `${ctx.t(`weekday.${slot.weekday}`)} ${slot.start}–${slot.end}`).join(" · "),
            status: group.active ? ctx.t("teacher.active") : ctx.t("group.inactive"),
          },
        }))}
      />
    </div>
  );
}
