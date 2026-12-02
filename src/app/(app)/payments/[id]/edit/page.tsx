import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ErrorNote, Field, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updatePayment } from "@/server/actions/payments";
import { canManage, getPayment, requireProfile } from "@/server/queries";

export default async function EditPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) redirect("/payments");
  const { id } = await params;
  const { error } = await searchParams;
  const payment = await getPayment(id);
  if (!payment || payment.cancelled) notFound();
  return (
    <div>
      <PageHeader title={ctx.t("payment.edit")} action={<Link href={`/payments/${id}`}>{ctx.t("common.back")}</Link>} />
      <ErrorNote code={error} t={ctx.t} />
      <p className="mb-4 text-sm text-muted-foreground">{payment.receiptNumber}</p>
      <form action={updatePayment} className="grid max-w-xl gap-4">
        <input type="hidden" name="id" value={payment.id} />
        <Field label={ctx.t("payment.payer")}>
          <Input name="payer_name" defaultValue={payment.payerName} required />
        </Field>
        <Field label={ctx.t("payment.amount")}>
          <Input name="amount" type="number" min="0.01" step="0.01" dir="ltr" defaultValue={payment.amountMad} required />
        </Field>
        <Field label={ctx.t("payment.paidOn")}>
          <Input name="paid_on" type="date" dir="ltr" defaultValue={payment.paidOn} required />
        </Field>
        <Field label={ctx.t("payment.method")}>
          <Select name="method" defaultValue={payment.method}>
            <option value="cash">{ctx.t("payment.cash")}</option>
            <option value="transfer">{ctx.t("payment.transfer")}</option>
          </Select>
        </Field>
        <Field label={ctx.t("payment.notes")}>
          <Textarea name="notes" defaultValue={payment.notes ?? ""} rows={2} />
        </Field>
        {payment.lines.map((line) => (
          <fieldset key={line.id} className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-3">
            <legend className="px-1 text-sm">{ctx.t("payment.period")}</legend>
            <input type="hidden" name="allocation_id" value={line.id} />
            <Field label={ctx.t("payment.year")}>
              <Input name={`year_${line.id}`} type="number" dir="ltr" defaultValue={line.year} required />
            </Field>
            <Field label={ctx.t("payment.month")}>
              <Input name={`month_${line.id}`} type="number" min={1} max={12} dir="ltr" defaultValue={line.month} required />
            </Field>
            <Field label={ctx.t("payment.amount")}>
              <Input name={`amount_${line.id}`} type="number" min="0.01" step="0.01" dir="ltr" defaultValue={line.amountMad} required />
            </Field>
          </fieldset>
        ))}
        <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
      </form>
    </div>
  );
}
