import { deleteLearner } from "@/server/actions/learners";
import { DataTable, type TableRow } from "@/components/data-table";
import { PrintButton } from "@/components/print-button";
import { PageHeader } from "@/components/ui-bits";
import { AddLearnerDialog } from "@/components/add-dialogs";
import { listFeeOptions } from "@/server/center-config";
import { displayName } from "@/lib/names";
import { allowedColumns } from "@/lib/views";
import { loadView } from "@/server/views";
import {
  canManage,
  canWriteDirectory,
  learnerColumnFacts,
  learnerOverview,
  learnerProgress,
  listEstablishments,
  listGroups,
  listGuardians,
  listLearnersPage,
  requireProfile,
} from "@/server/queries";
import { compareCells, parseLearnerPageParams } from "@/lib/learner-page";
import { StatCard } from "@/components/stat-card";

export default async function LearnersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireProfile();
  const [params, groups, state, overview] = await Promise.all([
    searchParams,
    listGroups(),
    loadView(ctx.profile, "learners"),
    learnerOverview(),
  ]);
  const visible = state.columns.includes("progress")
    ? state.columns
    : (() => {
        const at = state.columns.indexOf("level");
        const next = [...state.columns];
        next.splice(at >= 0 ? at + 1 : next.length, 0, "progress");
        return next;
      })();
  // 1.4.2: search, filters, sort and page live in the URL and are applied in SQL (server-side pagination).
  const query = parseLearnerPageParams(params, state, ctx.locale === "ar" ? "ar" : "fr", visible);
  const result = await listLearnersPage(query);
  const [facts, progress, activeProgress] = await Promise.all([
    learnerColumnFacts(result.rows.map((learner) => learner.id)),
    learnerProgress(result.rows),
    learnerProgress(overview.active),
  ]);
  // 1.2.4a: general figures above the list (no payment figure here: payments stay in the Paiements view).
  const tag = ctx.locale === "ar" ? "ar-MA" : "fr-MA";
  const n = (value: number) => value.toLocaleString(tag);
  const active = overview.active;
  const averageProgress = active.length
    ? Math.round((active.reduce((sum, learner) => sum + (activeProgress.get(learner.id) ?? 0), 0) / active.length) * 10) / 10
    : 0;
  const byCircle = groups
    .map((group) => ({
      id: group.id,
      label: displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale),
      count: overview.byCircle.get(group.id) ?? 0,
    }))
    .filter((row) => row.count > 0);
  const noCircle = overview.noCircle;
  const levelCounts = new Map<string, { label: string; order: number; count: number }>();
  for (const learner of active) {
    const reached = learner.level.reached;
    const key = reached ? reached.id : "none";
    const entry = levelCounts.get(key) ?? {
      label: reached ? (ctx.locale === "ar" ? reached.labelAr : reached.labelFr) : ctx.t("level.none"),
      order: reached ? reached.minHizbs : -1,
      count: 0,
    };
    entry.count += 1;
    levelCounts.set(key, entry);
  }
  const byLevel = [...levelCounts.values()].sort((a, b) => a.order - b.order);
  const manage = canManage(ctx.profile.role);
  const write = canWriteDirectory(ctx.profile.role);
  // 1.4.3: data of the unified « add a learner » pop-up (same sources as /learners/new), only for writers.
  const [addGuardians, addCenters, addFees] = write
    ? await Promise.all([
        listGuardians(),
        ctx.profile.role === "super_admin" ? listEstablishments() : Promise.resolve([]),
        listFeeOptions(),
      ])
    : [[], [], []];
  const addCircles =
    write && ctx.profile.role === "teacher"
      ? groups
          .filter((group) => group.active && group.teacherId === ctx.session.userId)
          .map((group) => ({ id: group.id, name: group.name, nameAr: group.nameAr }))
      : [];
  const columns = allowedColumns("learners", ctx.profile.role).map((column) => ({
    id: column.id,
    label: ctx.t(`view.col.${column.id}`),
  }));
  const built: TableRow[] = result.rows.map((learner) => {
          const fact = facts.get(learner.id);
          const level = learner.level.reached
            ? ctx.locale === "ar"
              ? learner.level.reached.labelAr
              : learner.level.reached.labelFr
            : ctx.t("level.none");
          const done = progress.get(learner.id) ?? 0;
          return {
            id: learner.id,
            href: `/learners/${learner.id}`,
            progress: { done, total: 60, label: ctx.t("learner.progressLabel", { n: done }) },
            sortValues: {
              level: String(learner.level.reached ? learner.level.reached.minHizbs + 1 : 0).padStart(3, "0"),
              progress: String(done),
            },
            match: {
              status: learner.status,
              group: learner.groups.map((group) => group.id).join(","),
            },
            icons: write
              ? [
                  { href: `/learners/${learner.id}`, label: ctx.t("common.view"), kind: "view" as const },
                  { href: `/learners/${learner.id}/edit`, label: ctx.t("common.edit"), kind: "edit" as const },
                  {
                    label: ctx.t("common.delete"),
                    kind: "delete" as const,
                    confirm: {
                      action: deleteLearner,
                      fields: { id: learner.id },
                      title: ctx.t("learner.deleteTitle"),
                      body: ctx.t("learner.deleteBody"),
                      pending: ctx.t("common.saving"),
                      cancelLabel: ctx.t("common.cancel"),
                    },
                  },
                ]
              : undefined,
            cells: {
              name: displayName(learner, ctx.locale),
              group: learner.groups.map((group) => displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)).join(" · "),
              level,
              progress: String(done),
              status: ctx.t(`learner.${learner.status}`),
              kind: ctx.t(learner.kind === "child" ? "learner.child" : "learner.adult"),
              teacher: displayName({ fullName: fact?.teacher, fullNameAr: fact?.teacherAr }, ctx.locale),
              phone: learner.phone ?? "",
              absences: String(fact?.absences ?? 0),
              last: fact?.last ?? "",
              enrollment: learner.enrollmentDate,
              fee: manage ? String(learner.monthlyFeeMad) : "",
            },
          };
        });
  // Computed sort keys (level, progress, teacher, absences, last): same comparator as the table, then one page.
  const sortKey = query.sortKey;
  const rows = result.inMemory
    ? (sortKey
        ? [...built].sort((a, b) =>
            compareCells(a.sortValues?.[sortKey] ?? a.cells[sortKey] ?? "", b.sortValues?.[sortKey] ?? b.cells[sortKey] ?? "", query.sortDir),
          )
        : built
      ).slice(result.page * query.size, result.page * query.size + query.size)
    : built;
  const shownPage = result.page;
  return (
    <div>
      <PageHeader
        title={ctx.t("learner.title")}
        action={
          write ? (
            <>
              <AddLearnerDialog
                label={ctx.t("learner.new")}
                guardians={addGuardians}
                today={ctx.today.iso}
                establishments={addCenters.map((center) => ({ id: center.id, name: center.name, nameAr: center.nameAr }))}
                circles={addCircles}
                fees={addFees}
              />
              <PrintButton label={ctx.t("common.print")} />
            </>
          ) : null
        }
      />
      {write ? null : <p className="mb-4 text-sm text-muted-foreground">{ctx.t("learner.readOnly")}</p>}
      <section className="mb-3 grid grid-cols-2 gap-2.5 lg:grid-cols-3" data-testid="learner-stats">
        <StatCard label={ctx.t("learner.statTotal")} value={n(overview.total)} testId="learners-total" tone="blue" icon="people" />
        <StatCard label={ctx.t("learner.statActive")} value={n(active.length)} testId="learners-active" tone="green" icon="people" />
        <StatCard
          label={ctx.t("learner.statProgress")}
          value={`${n(averageProgress)}/60`}
          testId="learners-progress"
          tone="teal"
          icon="book"
        />
      </section>
      <section className="mb-5 grid gap-2.5 sm:grid-cols-2" data-testid="learner-breakdown">
        {(
          [
            ["circle", ctx.t("learner.statByCircle"), [...byCircle, ...(noCircle ? [{ id: "none", label: ctx.t("learner.noCircle"), count: noCircle }] : [])]],
            ["level", ctx.t("learner.statByLevel"), byLevel.map((row, index) => ({ id: String(index), label: row.label, count: row.count }))],
          ] as const
        ).map(([key, title, rows]) => (
          <div key={key} className="rounded-2xl bg-muted p-3 shadow-sm" data-testid={`learner-by-${key}`}>
            <p className="mb-2 text-[13px] font-semibold text-primary">{title}</p>
            {rows.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">{ctx.t("common.none")}</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {rows.map((row) => (
                  <li key={row.id} className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-[13px] text-primary">
                    <span className="break-words">{row.label}</span>
                    <span className="rounded-full bg-accent px-1.5 text-xs font-bold text-accent-foreground">{n(row.count)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </section>
      <DataTable
        screen="learners"
        path="/learners"
        columns={columns}
        visible={visible}
        sortOptions={["name", "group", "level", "progress"].map((id) => ({ id, label: ctx.t(`view.col.${id}`) }))}
        sortKey={query.sortKey}
        sortDir={query.sortKey ? query.sortDir : null}
        pageSize={query.size}
        views={state.views}
        filterValues={{ ...(query.status ? { status: query.status } : {}), ...(query.group ? { group: query.group } : {}) }}
        filters={[
          {
            id: "status",
            label: ctx.t("common.status"),
            options: ["active", "paused", "withdrawn"].map((status) => ({ value: status, label: ctx.t(`learner.${status}`) })),
          },
          {
            id: "group",
            label: ctx.t("group.title"),
            options: groups.map((group) => ({
              value: group.id,
              label: displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale),
            })),
          },
        ]}
        rows={rows}
        server={{ total: result.total, page: shownPage, query: query.q }}
      />
    </div>
  );
}
