import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LearnerForm } from "@/components/learner-form";
import { listFeeOptions } from "@/server/center-config";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { canWriteDirectory, getLearner, listGuardians, requireProfile } from "@/server/queries";

export default async function EditLearnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { id } = await params;
  const { error } = await searchParams;
  const ctx = await requireProfile();
  if (!canWriteDirectory(ctx.profile.role)) redirect(`/learners/${id}`);
  const learner = await getLearner(id);
  if (!learner) notFound();
  const guardians = await listGuardians();
  return (
    <div>
      <PageHeader
        title={ctx.t("learner.edit")}
        action={<Link href={`/learners/${id}`}>{ctx.t("common.back")}</Link>}
      />
      <ErrorNote code={error} t={ctx.t} />
      <LearnerForm learner={learner} guardians={guardians} today={ctx.today.iso} fees={await listFeeOptions()} />
    </div>
  );
}
