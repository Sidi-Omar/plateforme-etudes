import { FEATURES } from "@/lib/features";
import { redirect } from "next/navigation";
import { DataTable } from "@/components/data-table";
import { PageHeader } from "@/components/ui-bits";
import { displayName } from "@/lib/names";
import { allowedColumns } from "@/lib/views";
import { listGroups, listLearners, requireProfile } from "@/server/queries";
import { loadView } from "@/server/views";

export default async function ExamsPage() {
  const ctx = await requireProfile();
  if (!FEATURES.exams) redirect("/");
  const [learners, groups, state] = await Promise.all([
    listLearners(),
    listGroups(),
    loadView(ctx.profile, "exams"),
  ]);
  const columns = allowedColumns("exams", ctx.profile.role).map((column) => ({
    id: column.id,
    label: ctx.t(`view.col.${column.id}`),
  }));
  return (
    <div>
      <PageHeader title={ctx.t("level.title")} />
      <p className="mb-4 text-sm text-muted-foreground">{ctx.t("level.hint")}</p>
      <DataTable
        screen="exams"
        path="/exams"
        columns={columns}
        visible={state.columns}
        sortKey={state.sortKey}
        sortDir={state.sortDir}
        pageSize={state.pageSize}
        views={state.views}
        filterValues={state.filters}
        filters={[
          {
            id: "group",
            label: ctx.t("level.filter"),
            options: groups.map((group) => ({
              value: group.id,
              label: displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale),
            })),
          },
          {
            id: "eligible",
            label: ctx.t("level.eligible"),
            options: [
              { value: "yes", label: ctx.t("level.eligible") },
              { value: "no", label: ctx.t("level.pending") },
            ],
          },
        ]}
        rows={learners
          .filter((learner) => learner.status === "active")
          .map((learner) => {
            const reached = learner.level.reached;
            return {
              id: learner.id,
              href: `/learners/${learner.id}?tab=exams`,
              match: {
                group: learner.groups.map((group) => group.id).join(","),
                eligible: learner.level.eligible ? "yes" : "no",
              },
              action: { href: `/exams/new?learner=${learner.id}`, label: ctx.t("level.record") },
              cells: {
                name: displayName(learner, ctx.locale),
                group:
                  learner.groups.map((group) => displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)).join(" · ") ||
                  ctx.t("common.none"),
                level: reached ? (ctx.locale === "ar" ? reached.labelAr : reached.labelFr) : ctx.t("level.none"),
                hizbs: String(learner.level.hizbs),
              },
            };
          })}
      />
    </div>
  );
}
