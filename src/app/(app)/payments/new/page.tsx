import Link from "next/link";
import { redirect } from "next/navigation";
import { ErrorNote, Field, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatMad, formatMonth } from "@/lib/core/dates";
import { sumRemainders } from "@/lib/core/billing";
import { displayName } from "@/lib/names";
import { canManage, listUnpaid, requireProfile } from "@/server/queries";
import { savePayment } from "@/server/actions/payments";

export default async function NewPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; scope?: string; target?: string }>;
}) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) redirect("/payments");
  const query = await searchParams;
  const unpaid = await listUnpaid();
  const debtors = new Map<string, { scope: string; target: string; label: string; labelAr: string }>();
  for (const line of unpaid) {
    const target = line.learnerId ?? line.guardianId ?? "";
    debtors.set(`${line.scope}:${target}`, { scope: line.scope, target, label: line.label, labelAr: line.labelAr });
  }
  const selectedKey = query.scope && query.target ? `${query.scope}:${query.target}` : [...debtors.keys()][0];
  const selected = selectedKey ? debtors.get(selectedKey) : undefined;
  const lines = selected
    ? unpaid.filter((line) => line.scope === selected.scope && (line.learnerId ?? line.guardianId) === selected.target)
    : [];
  return (
    <div>
      <PageHeader title={ctx.t("payment.new")} action={<Link href="/payments">{ctx.t("common.back")}</Link>} />
      <ErrorNote code={query.error} t={ctx.t} />
      {debtors.size === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("payment.emptyUnpaid")}</p> : null}
      {debtors.size > 0 ? (
        <div className="mb-4 flex flex-wrap gap-2">
          {[...debtors.values()].map((debtor) => {
            const active = debtor.scope === selected?.scope && debtor.target === selected.target;
            return (
              <Link
                key={`${debtor.scope}:${debtor.target}`}
                href={`/payments/new?scope=${debtor.scope}&target=${debtor.target}`}
                className={`rounded-full border px-3 py-1 text-sm ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
              >
                {displayName({ fullName: debtor.label, fullNameAr: debtor.labelAr }, ctx.locale)}
              </Link>
            );
          })}
        </div>
      ) : null}
      {selected ? (
        <form action={savePayment} className="grid gap-4 card-edu p-4">
          <input type="hidden" name="scope" value={selected.scope} />
          <input type="hidden" name="target" value={selected.target} />
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">{ctx.t("payment.months")}</legend>
            {lines.map((line) => (
              <label key={`${line.year}-${line.month}`} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2">
                  <input type="checkbox" name="month" value={`${line.year}-${line.month}`} defaultChecked />
                  {formatMonth(line.year, line.month, ctx.locale)}
                </span>
                <span className="text-muted-foreground">
                  {ctx.t("payment.partial", {
                    paid: formatMad(line.paidMad, ctx.locale),
                    due: formatMad(line.dueMad, ctx.locale),
                  })}
                </span>
              </label>
            ))}
          </fieldset>
          <Field label={ctx.t("payment.payer")}>
            <Input name="payer_name" required defaultValue={displayName({ fullName: selected.label, fullNameAr: selected.labelAr }, ctx.locale)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={ctx.t("payment.amount")}>
              <Input name="amount" type="number" min="0.01" step="0.01" dir="ltr" required defaultValue={sumRemainders(lines)} />
            </Field>
            <Field label={ctx.t("payment.method")}>
              <Select name="method" defaultValue="cash">
                <option value="cash">{ctx.t("payment.cash")}</option>
                <option value="transfer">{ctx.t("payment.transfer")}</option>
              </Select>
            </Field>
            <Field label={ctx.t("payment.paidOn")}>
              <Input name="paid_on" type="date" dir="ltr" defaultValue={ctx.today.iso} />
            </Field>
          </div>
          <Field label={ctx.t("common.notes")}>
            <Textarea name="notes" />
          </Field>
          <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
        </form>
      ) : null}
    </div>
  );
}
