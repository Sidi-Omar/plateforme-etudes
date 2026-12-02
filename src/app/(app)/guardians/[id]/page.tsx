import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { RecordTabs } from "@/components/record-tabs";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { ErrorNote, Field, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { formatMad } from "@/lib/core/dates";
import { displayName } from "@/lib/names";
import { isDemoMode } from "@/lib/mode";
import { allowedTabs, resolveTab } from "@/lib/views";
import { archiveGuardian, deleteGuardian, saveGuardian } from "@/server/actions/learners";
import { resetAccountPassword } from "@/server/actions/staff";
import { canManage, listGuardians, listLearners, paymentsForSubject, requireProfile } from "@/server/queries";
import { FEATURES } from "@/lib/features";

export default async function GuardianPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; tab?: string; password?: string }>;
}) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role) || !FEATURES.guardians) redirect("/");
  const { id } = await params;
  const query = await searchParams;
  const guardians = await listGuardians();
  const guardian = guardians.find((item) => item.id === id);
  if (!guardian) notFound();
  const tab = resolveTab("guardian", ctx.profile.role, query.tab);
  const children = tab === "children" ? (await listLearners()).filter((learner) => learner.guardianId === guardian.id) : [];
  const payments = tab === "payments" ? await paymentsForSubject({ guardianId: guardian.id }) : [];
  const tabs = allowedTabs("guardian", ctx.profile.role).map((item) => ({
    id: item.id,
    label: ctx.t(`view.tab.${item.id}`),
    href: `/guardians/${guardian.id}?tab=${item.id}`,
  }));
  return (
    <div>
      <PageHeader
        title={displayName(guardian, ctx.locale)}
        action={<Link href="/guardians">{ctx.t("common.back")}</Link>}
      />
      <p className="mb-3 text-sm text-muted-foreground">
        {guardian.phone}
        {guardian.active ? "" : ` · ${ctx.t("life.archived")}`}
      </p>
      <ErrorNote code={query.error} t={ctx.t} />
      {query.password ? (
        <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {ctx.t(isDemoMode() ? "life.passwordReset" : "life.passwordSent")}
        </p>
      ) : null}
      <RecordTabs tabs={tabs} current={tab} />
      {tab === "profil" ? (
        <div>
          <form action={saveGuardian} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="id" value={guardian.id} />
            <Field label={ctx.t("common.name")}>
              <Input name="full_name" dir="ltr" defaultValue={guardian.fullName} required />
            </Field>
            <Field label={ctx.t("common.nameAr")}>
              <Input name="full_name_ar" dir="rtl" defaultValue={guardian.fullNameAr ?? ""} />
            </Field>
            <Field label={ctx.t("common.phone")}>
              <Input name="phone" dir="ltr" defaultValue={guardian.phone} required />
            </Field>
            <Field label={ctx.t("common.email")}>
              <Input name="email" type="email" dir="ltr" defaultValue={guardian.email ?? ""} />
            </Field>
            <div className="sm:col-span-2">
              <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
            </div>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            <ConfirmSubmit
              action={archiveGuardian}
              fields={{ id: guardian.id, active: guardian.active ? "false" : "true" }}
              label={guardian.active ? ctx.t("life.archive") : ctx.t("life.restore")}
              title={ctx.t("life.confirmTitle")}
              body={ctx.t("life.confirmBody")}
              reasonLabel={guardian.active ? ctx.t("life.reason") : undefined}
              pending={ctx.t("common.saving")}
              cancelLabel={ctx.t("common.cancel")}
            />
            {guardian.children === 0 && guardian.payments === 0 ? (
              <ConfirmSubmit
                action={deleteGuardian}
                fields={{ id: guardian.id }}
                label={ctx.t("common.delete")}
                title={ctx.t("life.confirmTitle")}
                body={ctx.t("life.deleteEmpty")}
                pending={ctx.t("common.saving")}
                cancelLabel={ctx.t("common.cancel")}
                variant="destructive"
              />
            ) : (
              <p className="text-sm text-muted-foreground">{ctx.t("life.kept")}</p>
            )}
          </div>
        </div>
      ) : null}
      {tab === "children" ? (
        children.length === 0 ? (
          <p className="text-sm text-muted-foreground">{ctx.t("common.none")}</p>
        ) : (
          <ul className="grid gap-2">
            {children.map((learner) => (
              <li key={learner.id}>
                <Link href={`/learners/${learner.id}`} className="text-primary">
                  {displayName(learner, ctx.locale)}
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}
      {tab === "payments" ? (
        payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{ctx.t("payment.emptyHistory")}</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {payments.map((payment) => (
              <li key={payment.id} className={payment.cancelled ? "line-through opacity-70" : ""}>
                <Link href={`/payments/${payment.id}`} className="text-primary no-underline">
                  {payment.receiptNumber}
                </Link>
                {" · "}
                {payment.paidOn} · {formatMad(payment.amountMad, ctx.locale)}
              </li>
            ))}
          </ul>
        )
      ) : null}
      {tab === "access" ? (
        guardian.profileId ? (
          <form action={resetAccountPassword} className="grid max-w-xl gap-4">
            <input type="hidden" name="id" value={guardian.profileId} />
            <input type="hidden" name="next" value={`/guardians/${guardian.id}?tab=access`} />
            {isDemoMode() ? (
              <Field label={ctx.t("life.resetPassword")}>
                <Input name="password" type="text" dir="ltr" minLength={8} required />
              </Field>
            ) : (
              <p className="text-sm text-muted-foreground">{ctx.t("life.resetByEmail")}</p>
            )}
            <SubmitButton label={ctx.t("life.resetPassword")} pendingLabel={ctx.t("common.saving")} />
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">{ctx.t("portal.accessHint")}</p>
        )
      ) : null}
    </div>
  );
}
