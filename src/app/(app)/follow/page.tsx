import Link from "next/link";
import { PageHeader } from "@/components/ui-bits";
import { Select } from "@/components/ui/select";
import { formatDate } from "@/lib/core/dates";
import { displayName } from "@/lib/names";
import { plannedPerWeek } from "@/lib/schedule";
import { centerPilot, circlePlans, requireProfile } from "@/server/queries";

export default async function FollowPage({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const ctx = await requireProfile();
  const query = await searchParams;
  const pilot = await centerPilot(ctx.today.iso, ctx.today.iso, ctx.today.iso);
  const groupId = query.group && pilot.staleGroups.some((group) => group.id === query.group) ? query.group : "";
  const learners = pilot.staleLearners.filter((learner) => !groupId || learner.groupId === groupId);
  const groups = groupId ? pilot.staleGroups.filter((group) => group.id === groupId) : pilot.staleGroups;
  const plans = await circlePlans(groups.map((group) => group.id));
  return (
    <div>
      <PageHeader title={ctx.t("follow.title")} />
      <p className="mb-4 text-sm text-muted-foreground">{ctx.t("follow.hint", { days: pilot.staleDays })}</p>
      <form className="mb-6 grid gap-2 sm:grid-cols-[1fr_auto]" method="get">
        <Select name="group" defaultValue={groupId} aria-label={ctx.t("follow.filter")}>
          <option value="">{ctx.t("follow.allGroups")}</option>
          {pilot.staleGroups.map((group) => (
            <option key={group.id} value={group.id}>
              {displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)}
            </option>
          ))}
        </Select>
        <button className="min-h-11 rounded-md border border-border bg-card px-4 text-sm" type="submit">
          {ctx.t("follow.filter")}
        </button>
      </form>
      <section>
        <h2 className="mb-3 font-semibold">{ctx.t("follow.groups")}</h2>
        <div className="grid gap-2">
          {groups.map((group) => {
            const plan = plans.get(group.id);
            const rhythm = plan
              ? ctx.t("config.rhythm", {
                  label: plan.perWeek == null ? ctx.t("config.daily") : ctx.t("config.perWeek", { n: plannedPerWeek(plan.perWeek, plan.restWeekdays) }),
                })
              : "";
            return (
            <article key={group.id} className="card-edu px-4 py-3 text-sm">
              <p className="font-medium">{displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)}</p>
              <p className="mt-1 text-muted-foreground">
                {ctx.t("follow.hizbs", { n: group.hizbs })} · {ctx.t("follow.people", { n: group.learners })}
                {rhythm ? ` · ${rhythm}` : ""}
              </p>
            </article>
            );
          })}
        </div>
      </section>
      <section className="mt-8">
        <h2 className="mb-3 font-semibold">{ctx.t("follow.learners")}</h2>
        {learners.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("follow.empty")}</p> : null}
        <div className="grid gap-3">
          {learners.map((learner) => (
            <article key={learner.id} className="card-edu px-4 py-3">
              <Link href={`/learners/${learner.id}?tab=progress`} className="font-medium">
                {displayName(learner, ctx.locale)}
              </Link>
              <p className="text-sm text-muted-foreground">
                {displayName({ name: learner.groupName, nameAr: learner.groupNameAr }, ctx.locale) || ctx.t("common.none")}
              </p>
              <ul className="mt-2 grid gap-1 text-sm">
                {learner.hizbs.map((hizb) => (
                  <li key={hizb.hizb}>
                    <span dir="ltr">{hizb.hizb}</span>
                    {" · "}
                    {hizb.since ? ctx.t("follow.since", { date: formatDate(hizb.since, ctx.locale) }) : ctx.t("follow.never")}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
