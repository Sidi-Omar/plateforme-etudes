import Link from "next/link";
import { formatDate } from "@/lib/core/dates";
import { displayName } from "@/lib/names";
import { formatHomeRevisionRange, groupHomeRevisions } from "@/modules/quran/home-revision";
import { validateHomeRevision } from "@/server/actions/home-revisions";
import { canWriteDirectory, listCenterHomeRevisions, listGroups, requireProfile } from "@/server/queries";
import { SubmitButton } from "@/components/submit-button";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

export default async function HomeRevisionsPage({
  searchParams,
}: {
  searchParams: Promise<{ group?: string; q?: string; saved?: string; error?: string }>;
}) {
  const query = await searchParams;
  const ctx = await requireProfile();
  if (!canWriteDirectory(ctx.profile.role)) {
    return (
      <div>
        <PageHeader title={ctx.t("nav.homeRevisions")} />
        <p className="text-sm text-muted-foreground">{ctx.t("errors.forbidden")}</p>
      </div>
    );
  }
  const groupId = /^[0-9a-f-]{36}$/i.test(query.group ?? "") ? query.group! : "";
  const needle = (query.q ?? "").trim();
  const [groups, rawRows] = await Promise.all([listGroups(), listCenterHomeRevisions({ groupId: groupId || undefined, q: needle || undefined })]);
  const batches = groupHomeRevisions(
    rawRows.map((row) => ({
      id: row.id,
      learnerId: row.learnerId,
      on: row.on,
      createdAt: row.createdAt,
      hizb: row.hizb,
      note: row.note,
      status: row.status,
    })),
  );

  return (
    <div>
      <PageHeader title={ctx.t("nav.homeRevisions")} hint={ctx.t("home.separate")} />
      {query.saved ? (
        <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary" data-testid="home-validated">
          {ctx.t("home.validatedDone")}
        </p>
      ) : null}
      <ErrorNote code={query.error} t={ctx.t} />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2" data-testid="home-revisions-filter">
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{ctx.t("home.filterGroup")}</span>
          <Select
            name="group"
            defaultValue={groupId}
            inline
          >
            <option value="">{ctx.t("home.allGroups")}</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{ctx.t("home.filterLearner")}</span>
          <input
            name="q"
            defaultValue={needle}
            className="min-h-11 rounded-md border border-input bg-card px-3 text-sm"
            placeholder={ctx.t("home.filterLearner")}
          />
        </label>
        <Button type="submit" variant="secondary">
          {ctx.t("dashboard.show")}
        </Button>
      </form>
      {batches.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("home.emptyCenter")}</p> : null}
      <ul className="grid gap-2" data-testid="home-revisions-list">
        {batches.map((batch) => {
          const row = rawRows.find((item) => item.id === batch.ids[0])!;
          const label = formatHomeRevisionRange(batch.hizbs, ctx.locale);
          const statusLabel = batch.status === "confirmed" ? ctx.t("home.validated") : ctx.t("home.declared");
          const circle = row.groupName ? displayName({ name: row.groupName, nameAr: row.groupNameAr }, ctx.locale) : ctx.t("common.none");
          return (
            <li key={batch.ids.join("-")} className="card-edu flex flex-wrap items-start justify-between gap-3 px-3 py-3 text-sm" data-testid="home-revision-row">
              <div className="min-w-0">
                <p>
                  {formatDate(batch.on, ctx.locale)} · {ctx.locale === "ar" ? <bdi dir="rtl">{label}</bdi> : label} · {statusLabel}
                </p>
                <p className="mt-1">
                  <Link href={`/learners/${batch.learnerId}`} className="text-primary">
                    {displayName({ fullName: row.fullName, fullNameAr: row.fullNameAr }, ctx.locale)}
                  </Link>
                  {" · "}
                  {circle}
                </p>
                {batch.note ? <p className="mt-0.5 text-muted-foreground">{batch.note}</p> : null}
              </div>
              {batch.status === "pending" ? (
                <form action={validateHomeRevision}>
                  {batch.ids.map((id) => (
                    <input key={id} type="hidden" name="id" value={id} />
                  ))}
                  <input type="hidden" name="group" value={groupId} />
                  <input type="hidden" name="q" value={needle} />
                  <SubmitButton label={ctx.t("home.validate")} pendingLabel={ctx.t("common.saving")} />
                </form>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
