import Link from "next/link";
import { notFound } from "next/navigation";
import { hizbNames, PeriodReport } from "@/components/period-report";
import { displayName } from "@/lib/names";
import { defaultPeriod } from "@/modules/quran/evaluation";
import { establishmentOf, getLearner, learnerReport, listGrades, loadMushaf, requireProfile } from "@/server/queries";

export default async function LearnerReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const ctx = await requireProfile();
  const learner = await getLearner(id);
  if (!learner) notFound();
  const fallback = defaultPeriod(ctx.today.iso);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(query.from ?? "") ? query.from! : fallback.from;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(query.to ?? "") ? query.to! : fallback.to;
  const [report, grades, mushaf, owner] = await Promise.all([
    learnerReport(id, from, to),
    listGrades(),
    loadMushaf(learner.establishmentId),
    ctx.establishment ? Promise.resolve(ctx.establishment) : establishmentOf(learner.establishmentId),
  ]);
  const centerName = displayName(
    { fullName: owner?.name ?? learner.establishmentName, fullNameAr: owner?.nameAr ?? learner.establishmentNameAr },
    ctx.locale,
  );
  return (
    <div>
      <p className="no-print mb-2 text-sm text-muted-foreground">
        <Link href={`/learners/${learner.id}`}>{displayName(learner, ctx.locale)}</Link>
      </p>
      <PeriodReport
        title={ctx.t("report.learnerTitle")}
        subtitle={displayName(learner, ctx.locale)}
        brand={{
          name: centerName,
          src: owner?.logoPath ? `/logo/${owner.id}` : null,
        }}
        from={from}
        to={to}
        locale={ctx.locale}
        t={ctx.t}
        grades={grades}
        hizbNames={hizbNames(mushaf.eighths)}
        blocks={[
          {
            id: learner.id,
            name: displayName(learner, ctx.locale),
            sessionsHeld: report.sessionsHeld,
            attended: report.attended,
            facts: report.facts,
            home: report.home,
          },
        ]}
      />
    </div>
  );
}
