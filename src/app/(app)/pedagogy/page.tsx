import { redirect } from "next/navigation";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { deleteGrade, deleteTier, saveGrades, saveKinds, saveLevels } from "@/server/actions";
import { canManage, levelSettings, listEstablishments, listGrades, listKinds, requireProfile } from "@/server/queries";
import { displayName } from "@/lib/names";

const TABLE = "w-full border-collapse text-sm";
const TH = "border-b border-border bg-[#F4F6F9] px-2 py-1.5 text-start text-xs font-medium text-[#5B6573]";
const TD = "border-b border-border px-2 py-1";
const CELL = "min-h-8 h-8 py-1 text-sm";

export default async function PedagogyPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; levels?: string; establishment?: string }>;
}) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) redirect("/");
  const query = await searchParams;
  const establishments = ctx.profile.establishmentId ? [] : await listEstablishments();
  const establishmentId = ctx.profile.establishmentId ?? query.establishment ?? establishments[0]?.id ?? "";
  const [grades, levels, kinds] = await Promise.all([
    establishmentId ? listGrades(establishmentId) : Promise.resolve([]),
    establishmentId ? levelSettings(establishmentId) : Promise.resolve(null),
    establishmentId ? listKinds(establishmentId) : Promise.resolve([]),
  ]);
  const passOptions = [...new Map((levels?.grades ?? []).map((grade) => [grade.value, grade])).values()].sort(
    (a, b) => b.value - a.value,
  );
  return (
    <div>
      <PageHeader title={ctx.t("pedagogy.title")} />
      <ErrorNote code={query.error} t={ctx.t} />
      {query.saved ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("pedagogy.saved")}</p> : null}
      {query.levels ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("level.levelsSaved")}</p> : null}

      <section className="mb-8">
        <h2 className="text-lg font-semibold">{ctx.t("level.tiers")}</h2>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">{ctx.t("level.tiersHint")}</p>
        {!establishmentId || !levels ? <p className="text-sm text-muted-foreground">{ctx.t("common.none")}</p> : null}
        {ctx.profile.role === "super_admin" && establishments.length > 0 ? (
          <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto]" method="get">
            <Select name="establishment" defaultValue={establishmentId}>
              {establishments.map((establishment) => (
                <option key={establishment.id} value={establishment.id}>
                  {displayName(establishment, ctx.locale)}
                </option>
              ))}
            </Select>
            <button className="min-h-11 rounded-md border border-border bg-card px-4 text-sm" type="submit">
              {ctx.t("session.show")}
            </button>
          </form>
        ) : null}
        {establishmentId && levels ? (
          <>
          <form action={saveLevels} className="grid gap-4">
            <input type="hidden" name="establishment_id" value={establishmentId} />
            <label className="grid max-w-sm gap-1 text-sm">
              <span>{ctx.t("level.pass")}</span>
              <Select name="pass_min_value" defaultValue={String(levels.passMin)}>
                {passOptions.map((grade) => (
                  <option key={grade.value} value={grade.value}>
                    {ctx.locale === "ar" ? grade.labelAr : grade.labelFr} ({grade.value})
                  </option>
                ))}
              </Select>
              <span className="text-xs text-muted-foreground">{ctx.t("level.passHint")}</span>
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="home_revisions" defaultChecked={levels.homeRevisions} />
              <span>{ctx.t("home.setting")}</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="grid gap-1 text-sm">
                <span>{ctx.t("follow.days")}</span>
                <Input name="revision_stale_days" type="number" min={1} dir="ltr" defaultValue={levels.staleDays} required />
              </label>
              <label className="grid gap-1 text-sm">
                <span>{ctx.t("follow.streak")}</span>
                <Input name="absence_streak" type="number" min={1} dir="ltr" defaultValue={levels.absenceStreak} required />
              </label>
              <label className="grid gap-1 text-sm">
                <span>{ctx.t("follow.redo")}</span>
                <Input name="redo_ratio_percent" type="number" min={1} max={100} dir="ltr" defaultValue={levels.redoPercent} required />
              </label>
              <label className="grid gap-1 text-sm">
                <span>{ctx.t("follow.absence")}</span>
                <Input name="absence_ratio_percent" type="number" min={1} max={100} dir="ltr" defaultValue={levels.absencePercent} required />
              </label>
            </div>
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className={TABLE} data-testid="tiers-table">
                <thead>
                  <tr>
                    <th className={TH}>{ctx.t("pedagogy.labelFr")}</th>
                    <th className={TH}>{ctx.t("pedagogy.labelAr")}</th>
                    <th className={TH}>{ctx.t("level.minHizbs")}</th>
                    <th className={TH}>{ctx.t("life.visible")}</th>
                  </tr>
                </thead>
                <tbody>
                  {levels.tiers.map((tier) => (
                    <tr key={tier.id}>
                      <td className={TD}>
                        <input type="hidden" name="tier_id" value={tier.id} />
                        <Input className={CELL} name={`tier_fr_${tier.id}`} defaultValue={tier.labelFr} aria-label={ctx.t("pedagogy.labelFr")} required />
                      </td>
                      <td className={TD}>
                        <Input className={CELL} name={`tier_ar_${tier.id}`} defaultValue={tier.labelAr} aria-label={ctx.t("pedagogy.labelAr")} required />
                      </td>
                      <td className={`${TD} w-28`}>
                        <Input className={CELL} name={`tier_min_${tier.id}`} type="number" min={0} dir="ltr" defaultValue={tier.minHizbs} aria-label={ctx.t("level.minHizbs")} required />
                      </td>
                      <td className={`${TD} w-20 text-center`}>
                        <input type="checkbox" name={`tier_active_${tier.id}`} defaultChecked={tier.active} aria-label={ctx.t("life.visible")} />
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#FAFBFC]">
                    <td className={TD}>
                      <Input className={CELL} name="new_tier_fr" placeholder={ctx.t("level.addTier")} aria-label={ctx.t("pedagogy.labelFr")} />
                    </td>
                    <td className={TD}>
                      <Input className={CELL} name="new_tier_ar" aria-label={ctx.t("pedagogy.labelAr")} />
                    </td>
                    <td className={TD}>
                      <Input className={CELL} name="new_tier_min" type="number" min={0} dir="ltr" aria-label={ctx.t("level.minHizbs")} />
                    </td>
                    <td className={TD} />
                  </tr>
                </tbody>
              </table>
            </div>
            <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {levels.tiers.map((tier) => (
              <ConfirmSubmit
                key={tier.id}
                action={deleteTier}
                fields={{ id: tier.id }}
                label={`${ctx.t("common.delete")} · ${ctx.locale === "ar" ? tier.labelAr : tier.labelFr}`}
                title={ctx.t("life.confirmTitle")}
                body={ctx.t("life.deleteEmpty")}
                pending={ctx.t("common.saving")}
                cancelLabel={ctx.t("common.cancel")}
                variant="destructive"
              />
            ))}
          </div>
          </>
        ) : null}
      </section>

      {establishmentId ? (
        <section>
          <h2 className="text-lg font-semibold">{ctx.t("pedagogy.title")}</h2>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">{ctx.t("pedagogy.hint")}</p>
          <form action={saveGrades} className="grid gap-4">
            <input type="hidden" name="establishment_id" value={establishmentId} />
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className={TABLE} data-testid="grades-table">
                <thead>
                  <tr>
                    <th className={TH}>{ctx.t("pedagogy.labelFr")}</th>
                    <th className={TH}>{ctx.t("pedagogy.labelAr")}</th>
                    <th className={TH}>{ctx.t("pedagogy.value")}</th>
                    <th className={TH}>{ctx.t("pedagogy.validates")}</th>
                    <th className={TH}>{ctx.t("life.visible")}</th>
                  </tr>
                </thead>
                <tbody>
                  {grades.map((grade) => (
                    <tr key={grade.id}>
                      <td className={TD}>
                        <input type="hidden" name="grade_id" value={grade.id} />
                        <Input className={CELL} name={`label_fr_${grade.id}`} defaultValue={grade.labelFr} aria-label={ctx.t("pedagogy.labelFr")} required />
                      </td>
                      <td className={TD}>
                        <Input className={CELL} name={`label_ar_${grade.id}`} defaultValue={grade.labelAr} aria-label={ctx.t("pedagogy.labelAr")} required />
                      </td>
                      <td className={`${TD} w-24`}>
                        <Input className={CELL} name={`value_${grade.id}`} type="number" dir="ltr" defaultValue={grade.value} aria-label={ctx.t("pedagogy.value")} required />
                      </td>
                      <td className={`${TD} w-24 text-center`}>
                        <input type="checkbox" name={`validates_${grade.id}`} defaultChecked={grade.validates} aria-label={ctx.t("pedagogy.validates")} />
                      </td>
                      <td className={`${TD} w-20 text-center`}>
                        <input type="checkbox" name={`active_${grade.id}`} defaultChecked={grade.active} aria-label={ctx.t("life.visible")} />
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#FAFBFC]">
                    <td className={TD}>
                      <Input className={CELL} name="new_label_fr" placeholder={ctx.t("pedagogy.add")} aria-label={ctx.t("pedagogy.labelFr")} />
                    </td>
                    <td className={TD}>
                      <Input className={CELL} name="new_label_ar" aria-label={ctx.t("pedagogy.labelAr")} />
                    </td>
                    <td className={TD}>
                      <Input className={CELL} name="new_value" type="number" dir="ltr" aria-label={ctx.t("pedagogy.value")} />
                    </td>
                    <td className={`${TD} text-center`}>
                      <input type="checkbox" name="new_validates" defaultChecked aria-label={ctx.t("pedagogy.validates")} />
                    </td>
                    <td className={TD} />
                  </tr>
                </tbody>
              </table>
            </div>
            <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {grades.map((grade) => (
              <ConfirmSubmit
                key={grade.id}
                action={deleteGrade}
                fields={{ id: grade.id }}
                label={`${ctx.t("common.delete")} · ${ctx.locale === "ar" ? grade.labelAr : grade.labelFr}`}
                title={ctx.t("life.confirmTitle")}
                body={ctx.t("life.deleteEmpty")}
                pending={ctx.t("common.saving")}
                cancelLabel={ctx.t("common.cancel")}
                variant="destructive"
              />
            ))}
          </div>
          <form action={saveKinds} className="mt-8 grid gap-4">
            <h2 className="text-lg font-semibold">{ctx.t("life.kinds")}</h2>
            <input type="hidden" name="establishment_id" value={establishmentId} />
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <table className={TABLE} data-testid="kinds-table">
                <thead>
                  <tr>
                    <th className={TH}>{ctx.t("pedagogy.labelFr")}</th>
                    <th className={TH}>{ctx.t("pedagogy.labelAr")}</th>
                    <th className={TH}>{ctx.t("life.visible")}</th>
                  </tr>
                </thead>
                <tbody>
                  {kinds.map((kind) => (
                    <tr key={kind.code}>
                      <td className={TD}>
                        <input type="hidden" name="kind_code" value={kind.code} />
                        <Input className={CELL} name={`kind_fr_${kind.code}`} defaultValue={kind.labelFr} aria-label={ctx.t("pedagogy.labelFr")} />
                      </td>
                      <td className={TD}>
                        <Input className={CELL} name={`kind_ar_${kind.code}`} defaultValue={kind.labelAr} aria-label={ctx.t("pedagogy.labelAr")} />
                      </td>
                      <td className={`${TD} w-20 text-center`}>
                        <input type="checkbox" name={`kind_active_${kind.code}`} defaultChecked={kind.active} aria-label={ctx.t("life.visible")} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
          </form>
        </section>
      ) : null}
    </div>
  );
}
