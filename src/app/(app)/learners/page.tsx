import { deleteLearner } from "@/server/actions/learners";
import { DataTable, type TableRow } from "@/components/data-table";
import { PrintButton } from "@/components/print-button";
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
  // 1.6.7: the level is no longer shown in this list (the progress /60 says it); it stays in the data and elsewhere.
  const visible = (
    state.columns.includes("progress")
      ? state.columns
      : (() => {
          const at = state.columns.indexOf("level");
          const next = [...state.columns];
          next.splice(at >= 0 ? at + 1 : next.length, 0, "progress");
          return next;
        })()
  ).filter((column) => column !== "level");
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
  // 1.6.8: key figures as one green strip, under the tools line (mockup).
  const summary = (
    <section className="grid w-full grid-cols-3 divide-x divide-border rounded-xl bg-success/10 py-2 text-center rtl:divide-x-reverse" data-testid="learner-stats">
      {(
        [
          ["learners-total", n(overview.total), ctx.t("learner.statTotalShort")],
          ["learners-active", n(active.length), ctx.t("learner.statActiveShort")],
          ["learners-progress", `${n(averageProgress)}/60`, ctx.t("learner.statProgressShort")],
        ] as const
      ).map(([testId, value, label]) => (
        <p key={testId} className="min-w-0 px-1 leading-tight">
          <span className="block text-lg font-bold text-foreground" data-testid={testId} dir="ltr">{value}</span>
          <span className="block truncate text-xs text-muted-foreground">{label}</span>
        </p>
      ))}
    </section>
  );
  return (
    <div>
      {/* 1.6.7: the visible title is the last breadcrumb item; the heading stays for screen readers. */}
      <h1 className="sr-only">{ctx.t("learner.title")}</h1>
      {write ? null : <p className="mb-4 text-sm text-muted-foreground">{ctx.t("learner.readOnly")}</p>}
      <DataTable
        screen="learners"
        path="/learners"
        columns={columns}
        visible={visible}
        sortOptions={["name", "group", "progress"].map((id) => ({ id, label: ctx.t(`view.col.${id}`) }))}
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
        compact
        summary={summary}
        toolbar={
          write ? (
            <>
              <PrintButton label={ctx.t("common.print")} iconOnly />
              <AddLearnerDialog
                label={ctx.t("learner.new")}
                shortLabel={ctx.t("common.new")}
                guardians={addGuardians}
                today={ctx.today.iso}
                establishments={addCenters.map((center) => ({ id: center.id, name: center.name, nameAr: center.nameAr }))}
                circles={addCircles}
                fees={addFees}
              />
            </>
          ) : null
        }
        chips={{
          filterId: "group",
          label: ctx.t("view.col.group"),
          allLabel: ctx.t("common.all"),
          allCount: overview.total,
          options: [...byCircle.map((row) => ({ value: row.id, label: row.label, count: row.count }))],
        }}
      />
    </div>
  );
}
