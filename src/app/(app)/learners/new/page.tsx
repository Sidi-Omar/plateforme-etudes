import Link from "next/link";
import { LearnerForm } from "@/components/learner-form";
import { listFeeOptions } from "@/server/center-config";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { canWriteDirectory, listEstablishments, listGroups, listGuardians, requireProfile } from "@/server/queries";
import { redirect } from "next/navigation";

export default async function NewLearnerPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const ctx = await requireProfile();
  if (!canWriteDirectory(ctx.profile.role)) redirect("/learners");
  const { error } = await searchParams;
  const teacher = ctx.profile.role === "teacher";
  const [guardians, centers, groups] = await Promise.all([
    listGuardians(),
    ctx.profile.role === "super_admin" ? listEstablishments() : Promise.resolve([]),
    teacher ? listGroups() : Promise.resolve([]),
  ]);
  const circles = groups
    .filter((group) => group.active && group.teacherId === ctx.session.userId)
    .map((group) => ({ id: group.id, name: group.name, nameAr: group.nameAr }));
  return (
    <div>
      <PageHeader title={ctx.t("learner.new")} action={<Link href="/learners">{ctx.t("common.back")}</Link>} />
      <ErrorNote code={error} t={ctx.t} />
      {teacher && circles.length === 0 ? <p className="mb-4 text-sm text-muted-foreground">{ctx.t("learner.circleHint")}</p> : null}
      <LearnerForm guardians={guardians} today={ctx.today.iso} establishments={centers} circles={circles} fees={await listFeeOptions()} />
    </div>
  );
}
