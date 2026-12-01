import Link from "next/link";
import { notFound } from "next/navigation";
import { hizbNames, PeriodReport } from "@/components/period-report";
import { displayName } from "@/lib/names";
import { defaultPeriod } from "@/modules/quran/evaluation";
import { establishmentOf, getGroup, groupEstablishmentId, groupReport, listGrades, loadMushaf, requireProfile } from "@/server/queries";

export default async function GroupReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const ctx = await requireProfile();
  const group = await getGroup(id);
  if (!group) notFound();
  const fallback = defaultPeriod(ctx.today.iso);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(query.from ?? "") ? query.from! : fallback.from;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(query.to ?? "") ? query.to! : fallback.to;
  const centerId = ctx.profile.establishmentId ?? (await groupEstablishmentId(id));
  const [report, grades, mushaf, owner] = await Promise.all([
    groupReport(id, from, to),
    listGrades(),
    centerId ? loadMushaf(centerId) : Promise.resolve(null),
    ctx.establishment ? Promise.resolve(ctx.establishment) : centerId ? establishmentOf(centerId) : Promise.resolve(null),
  ]);
  const name = displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale);
  return (
    <div>
      <p className="no-print mb-2 text-sm text-muted-foreground">
        <Link href={`/groups/${group.id}`}>{name}</Link>
      </p>
      <PeriodReport
        title={ctx.t("report.groupTitle")}
        subtitle={name}
        brand={
          owner
            ? {
                name: displayName({ fullName: owner.name, fullNameAr: owner.nameAr }, ctx.locale),
                src: owner.logoPath ? `/logo/${owner.id}` : null,
              }
            : undefined
        }
        from={from}
        to={to}
        locale={ctx.locale}
        t={ctx.t}
        grades={grades}
        hizbNames={hizbNames(mushaf?.eighths ?? [])}
        groupSessions={report.sessionsHeld}
        blocks={report.learners.map((learner) => ({
          id: learner.id,
          name: displayName({ fullName: learner.fullName, fullNameAr: learner.fullNameAr }, ctx.locale),
          sessionsHeld: learner.sessionsHeld,
          attended: learner.attended,
          facts: learner.facts,
          home: learner.home,
        }))}
      />
    </div>
  );
}
