import { CenterLogoForm } from "@/components/center-logo-form";
import { CenterMark } from "@/components/center-mark";
import { RowActions } from "@/components/row-actions";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { displayName } from "@/lib/names";
import { WEEKDAYS } from "@/lib/schedule";
import { restPeriods } from "@/lib/core/rest-days";
import type { Translator } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/types";
import type { CenterConfig } from "@/server/center-config";
import { addRestDate, deleteFeeTier, deleteRestDate, saveFeeTiers, saveFrequencies, saveRestDays, saveRevisionDelay } from "@/server/actions/center-config";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TABLE = "w-full border-collapse text-sm";
const TH = "border-b border-border bg-muted px-2 py-1.5 text-start text-xs font-medium text-muted-foreground";
const TD = "border-b border-border px-2 py-1";
const CELL = "min-h-8 h-8 py-1 text-sm";

/** EX-08 + EX-06: configuration of one centre (director: /center?tab=config, super admin: centre settings tab). */
export function CenterConfigPanel({
  establishmentId,
  config,
  next,
  t,
  locale,
  logo = null,
}: {
  establishmentId: string;
  config: CenterConfig;
  next: string;
  t: Translator;
  locale: Locale;
  logo?: {
    name: string;
    src: string | null;
    hasLogo: boolean;
    labels: {
      title: string;
      hint: string;
      upload: string;
      replace: string;
      remove: string;
      empty: string;
      saving: string;
      tooBig: string;
    };
  } | null;
}) {
  const hidden = (
    <>
      <input type="hidden" name="establishment_id" value={establishmentId} />
      <input type="hidden" name="next" value={next} />
    </>
  );
  const frequencyOptions = (
    <>
      <option value="daily">{t("config.daily")}</option>
      {[6, 5, 4, 3, 2, 1].map((n) => (
        <option key={n} value={String(n)}>
          {t("config.perWeek", { n })}
        </option>
      ))}
    </>
  );
  const confirmBase = { pending: t("common.saving"), cancelLabel: t("common.cancel") };
  return (
    <div className="grid gap-8" data-testid="center-config">
      {logo ? (
        <section>
          <div className="mb-3 flex items-center gap-3">
            <CenterMark name={logo.name} src={logo.src} className="size-16 text-lg" />
            <p className="text-sm text-muted-foreground">{logo.hasLogo ? logo.labels.hint : logo.labels.empty}</p>
          </div>
          <CenterLogoForm establishmentId={establishmentId} hasLogo={logo.hasLogo} labels={logo.labels} />
        </section>
      ) : null}
      <section>
        <h2 className="mb-1 text-lg font-semibold">{t("config.revisionDelay")}</h2>
        <p className="mb-3 text-sm text-muted-foreground">{t("config.revisionDelayHint")}</p>
        <form action={saveRevisionDelay} className="grid max-w-xs gap-2" data-testid="revision-delay">
          {hidden}
          <Input
            name="revision_delay_days"
            type="number"
            min={1}
            max={3650}
            dir="ltr"
            defaultValue={config.revisionDelayDays}
            required
            aria-label={t("config.revisionDelay")}
          />
          <div>
            <SubmitButton label={t("common.save")} pendingLabel={t("common.saving")} />
          </div>
        </form>
      </section>
      <section id="fee-types" className="min-w-0 scroll-mt-44">
        <h2 className="mb-1 text-lg font-semibold">{t("config.fees")}</h2>
        <p className="mb-3 text-sm text-muted-foreground">{t("config.feesHint")}</p>
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <Table className={`${TABLE} min-w-[36rem]`} data-testid="fee-tiers">
            <TableHeader>
              <TableRow>
                <TableHead className={TH}>{t("config.feeName")}</TableHead>
                <TableHead className={TH}>{t("config.feeNameAr")}</TableHead>
                <TableHead className={TH}>{t("config.amount")}</TableHead>
                <TableHead className={TH}>{t("config.feeLearners")}</TableHead>
                <TableHead className={`${TH} w-16`} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {config.fees.map((fee) => (
                <TableRow key={fee.id}>
                  <TableCell className={TD}>
                    <input form="fee-form" type="hidden" name="fee_id" value={fee.id} />
                    <Input form="fee-form" className={CELL} name={`fee_fr_${fee.id}`} defaultValue={fee.labelFr} required aria-label={t("config.feeName")} />
                  </TableCell>
                  <TableCell className={TD}>
                    <Input form="fee-form" className={CELL} name={`fee_ar_${fee.id}`} dir="rtl" defaultValue={fee.labelAr ?? ""} aria-label={t("config.feeNameAr")} />
                  </TableCell>
                  <TableCell className={`${TD} w-32`}>
                    <Input form="fee-form" className={CELL} name={`fee_amount_${fee.id}`} type="number" min="0" step="0.01" dir="ltr" defaultValue={fee.amountMad} aria-label={t("config.amount")} />
                  </TableCell>
                  <TableCell className={`${TD} w-24 text-center`}>{fee.learners}</TableCell>
                  <TableCell className={`${TD} text-end`}>
                    <RowActions
                      icons={[
                        {
                          kind: "delete",
                          label: t("common.delete"),
                          confirm: {
                            action: deleteFeeTier,
                            fields: { id: fee.id, establishment_id: establishmentId, next },
                            title: t("life.confirmTitle"),
                            body: t("config.deleteFee", { name: locale === "ar" ? fee.labelAr || fee.labelFr : fee.labelFr }),
                            ...confirmBase,
                          },
                        },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/50">
                <TableCell className={TD}>
                  <Input form="fee-form" className={CELL} name="new_fee_fr" placeholder={t("config.addFee")} aria-label={t("config.feeName")} />
                </TableCell>
                <TableCell className={TD}>
                  <Input form="fee-form" className={CELL} name="new_fee_ar" dir="rtl" aria-label={t("config.feeNameAr")} />
                </TableCell>
                <TableCell className={TD}>
                  <Input form="fee-form" className={CELL} name="new_fee_amount" type="number" min="0" step="0.01" dir="ltr" aria-label={t("config.amount")} />
                </TableCell>
                <TableCell className={TD} />
                <TableCell className={TD} />
              </TableRow>
            </TableBody>
          </Table>
        </div>
        <form id="fee-form" action={saveFeeTiers} className="mt-2">
          {hidden}
          <SubmitButton label={t("common.save")} pendingLabel={t("common.saving")} />
        </form>
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("config.rest")}</h2>
        <form action={saveRestDays} className="mb-4 grid gap-2">
          {hidden}
          <p className="text-sm text-muted-foreground">{t("config.restWeekly")}</p>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => (
              <label key={day} className="flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm">
                <input type="checkbox" name="rest_weekday" value={day} defaultChecked={config.restWeekdays.includes(day)} />
                {t(`weekday.${day}`)}
              </label>
            ))}
          </div>
          <div>
            <SubmitButton label={t("common.save")} pendingLabel={t("common.saving")} />
          </div>
        </form>
        <p className="mb-2 text-sm text-muted-foreground">{t("config.restDates")}</p>
        {/* 1.6.5: consecutive dates with the same label show as one period; deleting it removes every day. */}
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <Table className={TABLE} data-testid="rest-dates">
            <TableHeader>
              <TableRow>
                <TableHead className={TH}>{t("config.restFrom")}</TableHead>
                <TableHead className={TH}>{t("config.restTo")}</TableHead>
                <TableHead className={TH}>{t("config.restDays")}</TableHead>
                <TableHead className={TH}>{t("config.label")}</TableHead>
                <TableHead className={`${TH} w-16`} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {restPeriods(config.restDates).map((period) => (
                <TableRow key={period.ids[0]} data-testid="rest-period">
                  <TableCell className={TD} dir="ltr">{period.from}</TableCell>
                  <TableCell className={TD} dir="ltr">{period.days > 1 ? period.to : ""}</TableCell>
                  <TableCell className={`${TD} tabular-nums`}>{period.days}</TableCell>
                  <TableCell className={TD}>{period.label ?? ""}</TableCell>
                  <TableCell className={`${TD} text-end`}>
                    <RowActions
                      icons={[
                        {
                          kind: "delete",
                          label: t("common.delete"),
                          confirm: {
                            action: deleteRestDate,
                            fields: { ids: period.ids.join(","), establishment_id: establishmentId, next },
                            title: t("config.deleteDate"),
                            body: `${period.from}${period.days > 1 ? ` → ${period.to}` : ""}${period.label ? ` · ${period.label}` : ""}`,
                            ...confirmBase,
                          },
                        },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/50">
                <TableCell className={TD}>
                  <Input form="rest-date-form" className={CELL} name="on_date" type="date" dir="ltr" required aria-label={t("config.restFrom")} />
                </TableCell>
                <TableCell className={TD}>
                  <Input form="rest-date-form" className={CELL} name="to_date" type="date" dir="ltr" aria-label={t("config.restTo")} />
                </TableCell>
                <TableCell className={TD}>
                  <Input
                    form="rest-date-form"
                    className={`${CELL} w-20`}
                    name="days"
                    type="number"
                    min={1}
                    max={366}
                    inputMode="numeric"
                    placeholder="1"
                    aria-label={t("config.restDays")}
                  />
                </TableCell>
                <TableCell className={TD}>
                  <Input form="rest-date-form" className={CELL} name="label" aria-label={t("config.label")} />
                </TableCell>
                <TableCell className={TD} />
              </TableRow>
            </TableBody>
          </Table>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{t("config.restHint")}</p>
        <form id="rest-date-form" action={addRestDate} className="mt-2">
          {hidden}
          <SubmitButton label={t("config.addDate")} pendingLabel={t("common.saving")} />
        </form>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">{t("config.frequency")}</h2>
        <p className="mb-3 text-sm text-muted-foreground">{t("config.frequencyHint")}</p>
        <form action={saveFrequencies} className="grid gap-3">
          {hidden}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <Table className={TABLE} data-testid="circle-frequencies">
                <TableHeader>
                  <TableRow>
                    <TableHead className={TH}>{t("config.circle")}</TableHead>
                    <TableHead className={TH}>{t("config.frequency")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {config.groups.length === 0 ? (
                    <TableRow>
                      <TableCell className={TD} colSpan={2}>{t("config.noCircles")}</TableCell>
                    </TableRow>
                  ) : null}
                  {config.groups.map((group) => (
                    <TableRow key={group.id}>
                      <TableCell className={TD}>
                        <input type="hidden" name="group_id" value={group.id} />
                        {displayName({ name: group.name, nameAr: group.nameAr }, locale)}
                      </TableCell>
                      <TableCell className={`${TD} w-56`}>
                        <Select className={CELL} name={`freq_group_${group.id}`} defaultValue={group.perWeek ? String(group.perWeek) : "daily"} aria-label={t("config.frequency")}>
                          {frequencyOptions}
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <Table className={TABLE} data-testid="teacher-frequencies">
                <TableHeader>
                  <TableRow>
                    <TableHead className={TH}>{t("config.teacher")}</TableHead>
                    <TableHead className={TH}>{t("config.frequency")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {config.teachers.length === 0 ? (
                    <TableRow>
                      <TableCell className={TD} colSpan={2}>{t("config.noTeachers")}</TableCell>
                    </TableRow>
                  ) : null}
                  {config.teachers.map((teacher) => (
                    <TableRow key={teacher.id}>
                      <TableCell className={TD}>
                        <input type="hidden" name="teacher_id" value={teacher.id} />
                        {displayName(teacher, locale)}
                      </TableCell>
                      <TableCell className={`${TD} w-56`}>
                        <Select className={CELL} name={`freq_teacher_${teacher.id}`} defaultValue={teacher.perWeek ? String(teacher.perWeek) : "daily"} aria-label={t("config.frequency")}>
                          {frequencyOptions}
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
          <div>
            <SubmitButton label={t("common.save")} pendingLabel={t("common.saving")} />
          </div>
        </form>
      </section>

    </div>
  );
}
