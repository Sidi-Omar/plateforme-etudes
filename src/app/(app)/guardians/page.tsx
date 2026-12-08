import Link from "next/link";
import { redirect } from "next/navigation";
import { DataTable } from "@/components/data-table";
import { SummaryStrip } from "@/components/compact-bits";
import { ErrorNote } from "@/components/ui-bits";
import { displayName } from "@/lib/names";
import { allowedColumns } from "@/lib/views";
import { canManage, listGuardians, requireProfile } from "@/server/queries";
import { loadView } from "@/server/views";
import { FEATURES } from "@/lib/features";

export default async function GuardiansPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role) || !FEATURES.guardians) redirect("/");
  const { error } = await searchParams;
  const [guardians, state] = await Promise.all([listGuardians(), loadView(ctx.profile, "guardians")]);
  const columns = allowedColumns("guardians", ctx.profile.role).map((column) => ({
    id: column.id,
    label: ctx.t(`view.col.${column.id}`),
  }));
  return (
    <div>
      <h1 className="sr-only">{ctx.t("guardian.title")}</h1>
      <ErrorNote code={error} t={ctx.t} />
      {guardians.length === 0 ? <p className="mb-4 text-sm text-muted-foreground">{ctx.t("guardian.empty")}</p> : null}
      <DataTable
        screen="guardians"
        path="/guardians"
        columns={columns}
        visible={state.columns}
        sortKey={state.sortKey}
        sortDir={state.sortDir}
        pageSize={state.pageSize}
        views={state.views}
        filterValues={state.filters}
        compact
        compactCard={{ sub: "phone", meta: "children" }}
        summary={
          <SummaryStrip
            testId="guardian-summary"
            items={[
              { testId: "guardians-total", value: String(guardians.length), label: ctx.t("guardian.title") },
              { testId: "guardians-active", value: String(guardians.filter((g) => g.active).length), label: ctx.t("teacher.active") },
              { testId: "guardians-children", value: String(guardians.reduce((sum, g) => sum + g.children, 0)), label: ctx.t("view.col.children") },
            ]}
          />
        }
        filters={[
          {
            id: "status",
            label: ctx.t("common.status"),
            options: [
              { value: "active", label: ctx.t("teacher.active") },
              { value: "inactive", label: ctx.t("life.archived") },
            ],
          },
        ]}
        rows={guardians.map((guardian) => ({
          id: guardian.id,
          href: `/guardians/${guardian.id}`,
          match: { status: guardian.active ? "active" : "inactive" },
          cells: {
            name: displayName(guardian, ctx.locale),
            phone: guardian.phone,
            children: String(guardian.children),
            email: guardian.email ?? "",
            status: guardian.active ? ctx.t("teacher.active") : ctx.t("life.archived"),
            payments: String(guardian.payments),
          },
        }))}
      />
      <p className="mt-4 text-sm text-muted-foreground">
        <Link href="/learners/new" className="text-primary">
          {ctx.t("learner.new")}
        </Link>
      </p>
    </div>
  );
}
