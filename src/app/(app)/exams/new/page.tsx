import { FEATURES } from "@/lib/features";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { displayName } from "@/lib/names";
import { saveExam } from "@/server/actions/pedagogy";
import { getLearner, levelSettings, requireProfile } from "@/server/queries";

export default async function NewExamPage({
  searchParams,
}: {
  searchParams: Promise<{ learner?: string; error?: string }>;
}) {
  const ctx = await requireProfile();
  if (!FEATURES.exams) redirect("/");
  const query = await searchParams;
  if (!query.learner) notFound();
  const learner = await getLearner(query.learner);
  if (!learner) notFound();
  const settings = await levelSettings(learner.establishmentId);
  const reached = learner.level.reached?.id ?? settings.tiers[0]?.id ?? "";
  return (
    <div>
      <PageHeader title={ctx.t("level.record")} />
      <p className="mb-1 text-sm text-muted-foreground">
        <Link href="/exams">{ctx.t("level.back")}</Link>
      </p>
      <h2 className="mb-4 text-xl font-semibold">
        <Link href={`/learners/${learner.id}`}>{displayName(learner, ctx.locale)}</Link>
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        {ctx.t("level.reached")} : {learner.level.reached ? (ctx.locale === "ar" ? learner.level.reached.labelAr : learner.level.reached.labelFr) : ctx.t("level.none")}
        {" · "}
        {ctx.t("level.hizbs", { n: learner.level.hizbs })}
      </p>
      <ErrorNote code={query.error} t={ctx.t} />
      <form action={saveExam} className="grid max-w-xl gap-4">
        <input type="hidden" name="learner_id" value={learner.id} />
        <label className="grid gap-1 text-sm">
          <span>{ctx.t("level.tier")}</span>
          <Select name="tier_id" defaultValue={reached} required>
            {settings.tiers.map((tier) => (
              <option key={tier.id} value={tier.id}>
                {ctx.locale === "ar" ? tier.labelAr : tier.labelFr}
              </option>
            ))}
          </Select>
        </label>
        <label className="grid gap-1 text-sm">
          <span>{ctx.t("level.date")}</span>
          <Input name="date" type="date" dir="ltr" defaultValue={ctx.today.iso} required />
        </label>
        <fieldset className="grid gap-2">
          <legend className="text-sm">{ctx.t("level.grade")}</legend>
          {settings.grades.map((grade, index) => (
            <label key={grade.id} className="flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm">
              <input type="radio" name="grade_id" value={grade.id} defaultChecked={index === 0} required />
              {ctx.locale === "ar" ? grade.labelAr : grade.labelFr}
            </label>
          ))}
        </fieldset>
        <label className="grid gap-1 text-sm">
          <span>{ctx.t("level.comment")}</span>
          <Textarea name="comment" rows={3} />
        </label>
        <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
      </form>
    </div>
  );
}
