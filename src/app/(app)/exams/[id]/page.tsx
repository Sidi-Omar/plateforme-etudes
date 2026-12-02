import { FEATURES } from "@/lib/features";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { displayName } from "@/lib/names";
import { saveExam } from "@/server/actions/pedagogy";
import { cancelEvaluation } from "@/server/actions/sessions";
import { canManage, getLearner, learnerExams, levelSettings, requireProfile } from "@/server/queries";

export default async function EditExamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await requireProfile();
  if (!FEATURES.exams) redirect("/");
  const { id } = await params;
  const { error } = await searchParams;
  const found = await findExam(id);
  if (!found) notFound();
  const { learnerId, exam } = found;
  const learner = await getLearner(learnerId);
  if (!learner) notFound();
  const settings = await levelSettings(learner.establishmentId);
  const manage = canManage(ctx.profile.role);
  return (
    <div>
      <PageHeader title={ctx.t("level.edit")} action={<Link href={`/learners/${learner.id}`}>{ctx.t("common.back")}</Link>} />
      <h2 className="mb-4 text-xl font-semibold">{displayName(learner, ctx.locale)}</h2>
      <ErrorNote code={error} t={ctx.t} />
      {exam.cancelled ? <p className="mb-4 text-sm text-muted-foreground">{ctx.t("life.cancelled", { reason: exam.cancelReason ?? "" })}</p> : null}
      <form action={saveExam} className="grid max-w-xl gap-4">
        <input type="hidden" name="id" value={exam.id} />
        <input type="hidden" name="learner_id" value={learner.id} />
        <label className="grid gap-1 text-sm">
          <span>{ctx.t("level.tier")}</span>
          <Select name="tier_id" defaultValue={exam.tierId ?? ""} required disabled={exam.cancelled}>
            {settings.tiers.map((tier) => (
              <option key={tier.id} value={tier.id}>
                {ctx.locale === "ar" ? tier.labelAr : tier.labelFr}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1 text-sm">
          <span>{ctx.t("level.date")}</span>
          <Input name="date" type="date" dir="ltr" defaultValue={exam.on} required disabled={exam.cancelled} />
        </label>
        <fieldset className="grid gap-2" disabled={exam.cancelled}>
          <legend className="text-sm">{ctx.t("level.grade")}</legend>
          {settings.grades.map((grade) => (
            <label key={grade.id} className="flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm">
              <input type="radio" name="grade_id" value={grade.id} defaultChecked={grade.id === exam.gradeId} required />
              {ctx.locale === "ar" ? grade.labelAr : grade.labelFr}
            </label>
          ))}
        </fieldset>
        <label className="grid gap-1 text-sm">
          <span>{ctx.t("level.comment")}</span>
          <Textarea name="comment" rows={3} defaultValue={exam.comment ?? ""} disabled={exam.cancelled} />
        </label>
        {exam.cancelled ? null : <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />}
      </form>
      {manage ? (
        <div className="mt-4">
          <ConfirmSubmit
            action={cancelEvaluation}
            fields={{ id: exam.id, learner_id: learner.id, restore: exam.cancelled ? "1" : "0" }}
            label={exam.cancelled ? ctx.t("life.restore") : ctx.t("life.cancelItem")}
            title={ctx.t("life.confirmTitle")}
            body={ctx.t("life.confirmBody")}
            reasonLabel={exam.cancelled ? undefined : ctx.t("life.reason")}
            pending={ctx.t("common.saving")}
            cancelLabel={ctx.t("common.cancel")}
          />
        </div>
      ) : null}
    </div>
  );
}

async function findExam(id: string) {
  const { listLearners } = await import("@/server/queries");
  const learners = await listLearners();
  for (const learner of learners) {
    const exams = await learnerExams(learner.id);
    const exam = exams.find((item) => item.id === id);
    if (exam) return { learnerId: learner.id, exam };
  }
  return null;
}
