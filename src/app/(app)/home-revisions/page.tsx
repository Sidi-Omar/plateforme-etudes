import Link from "next/link";
import { formatDate } from "@/lib/core/dates";
import { displayName } from "@/lib/names";
import { formatHomeRevisionRange, groupHomeRevisions } from "@/modules/quran/home-revision";
import { canWriteDirectory, homeRevisionLearners, listCenterHomeRevisions, listGroups, requireProfile } from "@/server/queries";
import { PageHeader } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

function shift(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * 1.5.2: home revisions, information only (no validation asked from staff). Reached from the figure on the
 * dashboard, not from the menu. Last 30 days by default; filters by circle, learner and dates.
 */
export default async function HomeRevisionsPage({
  searchParams,
}: {
  searchParams: Promise<{ group?: string; learner?: string; from?: string; to?: string }>;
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
  const today = ctx.today.iso;
  const to = ISO.test(query.to ?? "") && query.to! <= today ? query.to! : today;
  const from = ISO.test(query.from ?? "") && query.from! <= to ? query.from! : shift(to, -29);
  const groupId = UUID.test(query.group ?? "") ? query.group! : "";
  const learnerId = UUID.test(query.learner ?? "") ? query.learner! : "";
  const [groups, learners, rawRows] = await Promise.all([
    listGroups(),
    homeRevisionLearners(from, to),
    listCenterHomeRevisions({ groupId: groupId || undefined, learnerId: learnerId || undefined, from, to }),
  ]);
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
  const people = new Set(batches.map((batch) => batch.learnerId)).size;
  const field = "min-h-11 rounded-md border border-input bg-card px-3 text-sm";

  return (
    <div>
      <PageHeader title={ctx.t("nav.homeRevisions")} hint={ctx.t("home.listHint")} />
      <form method="get" className="mb-4 flex flex-wrap items-end gap-2" data-testid="home-revisions-filter">
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{ctx.t("home.filterGroup")}</span>
          <Select name="group" defaultValue={groupId} inline>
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
          <Select name="learner" defaultValue={learnerId} inline>
            <option value="">{ctx.t("home.allLearners")}</option>
            {learners.map((learner) => (
              <option key={learner.id} value={learner.id}>
                {displayName(learner, ctx.locale)}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{ctx.t("home.filterFrom")}</span>
          <input type="date" name="from" defaultValue={from} max={today} className={field} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{ctx.t("home.filterTo")}</span>
          <input type="date" name="to" defaultValue={to} max={today} className={field} />
        </label>
        <Button type="submit" variant="secondary">
          {ctx.t("dashboard.show")}
        </Button>
      </form>
      <p className="mb-3 text-sm text-muted-foreground" data-testid="home-revisions-count">
        {ctx.t("home.listCount", { days: String(batches.length), learners: String(people) })}
      </p>
      {batches.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("home.emptyCenter")}</p> : null}
      <ul className="grid gap-2" data-testid="home-revisions-list">
        {batches.map((batch) => {
          const row = rawRows.find((item) => item.id === batch.ids[0])!;
          const label = formatHomeRevisionRange(batch.hizbs, ctx.locale);
          const circle = row.groupName ? displayName({ name: row.groupName, nameAr: row.groupNameAr }, ctx.locale) : ctx.t("common.none");
          return (
            <li key={batch.ids.join("-")} className="card-edu px-3 py-3 text-sm" data-testid="home-revision-row">
              <p>
                {formatDate(batch.on, ctx.locale)} · {ctx.locale === "ar" ? <bdi dir="rtl">{label}</bdi> : label}
              </p>
              <p className="mt-1">
                <Link href={`/learners/${batch.learnerId}?tab=progress`} className="text-primary">
                  {displayName({ fullName: row.fullName, fullNameAr: row.fullNameAr }, ctx.locale)}
                </Link>
                {" · "}
                {circle}
              </p>
              {batch.note ? <p className="mt-0.5 text-muted-foreground">{batch.note}</p> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
