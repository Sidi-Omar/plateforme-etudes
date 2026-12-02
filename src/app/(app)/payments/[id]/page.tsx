import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintBrand } from "@/components/center-mark";
import { PrintButton } from "@/components/print-button";
import { formatDate, formatMad, formatMonth } from "@/lib/core/dates";
import { brandLabel } from "@/lib/brand";
import { displayName } from "@/lib/names";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { cancelPayment, restorePayment } from "@/server/actions/payments";
import { canManage, getReceipt, requireProfile } from "@/server/queries";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireProfile();
  const receipt = await getReceipt(id);
  const manage = canManage(ctx.profile.role);
  if (!receipt) notFound();
  const center = displayName(
    { fullName: receipt.establishmentName, fullNameAr: receipt.establishmentNameAr },
    ctx.locale,
  );
  return (
    <div>
      <div className="no-print mb-4 flex items-center justify-between">
        <Link href="/payments">{ctx.t("common.back")}</Link>
        <div className="flex flex-wrap items-center gap-3">
          {manage && !receipt.cancelled ? <Link href={`/payments/${id}/edit`}>{ctx.t("common.edit")}</Link> : null}
          {manage ? (
            <ConfirmSubmit
              action={receipt.cancelled ? restorePayment : cancelPayment}
              fields={{ id }}
              label={receipt.cancelled ? ctx.t("life.restore") : ctx.t("life.cancelItem")}
              title={ctx.t("life.confirmTitle")}
              body={ctx.t("life.confirmBody")}
              reasonLabel={receipt.cancelled ? undefined : ctx.t("life.reason")}
              pending={ctx.t("common.saving")}
              cancelLabel={ctx.t("common.cancel")}
            />
          ) : null}
          <PrintButton label={ctx.t("common.print")} />
        </div>
      </div>
      <article className={`mx-auto max-w-xl rounded-xl border border-border bg-card p-6 text-sm print:border-0 ${receipt.cancelled ? "line-through" : ""}`}>
        {receipt.cancelled ? <p className="mb-4 text-sm no-underline">{ctx.t("life.cancelled", { reason: receipt.cancelReason ?? "" })}</p> : null}
        <header className="mb-6 border-b border-border pb-4">
          <PrintBrand
            name={center}
            src={receipt.logoPath ? `/logo/${receipt.establishmentId}` : null}
          />
          <p className="text-xs uppercase tracking-wide text-muted-foreground">{brandLabel(ctx.brand, ctx.locale)}</p>
          <h1 className="text-2xl font-semibold">{ctx.t("payment.receiptTitle")}</h1>
          <p>{center}</p>
          {receipt.city ? <p className="text-muted-foreground">{receipt.city}</p> : null}
        </header>
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-muted-foreground">{ctx.t("payment.receiptNumber")}</dt>
            <dd>{receipt.receiptNumber}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{ctx.t("payment.paidOn")}</dt>
            <dd>{formatDate(receipt.paidOn, ctx.locale)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{ctx.t("payment.payer")}</dt>
            <dd>{receipt.payerName}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{ctx.t("payment.method")}</dt>
            <dd>{ctx.t(`payment.${receipt.method}`)}</dd>
          </div>
        </dl>
        <Table className="mt-6 w-full text-start">
          <TableHeader>
            <TableRow className="border-b border-border text-muted-foreground">
              <TableHead className="py-2 font-medium">{ctx.t("payment.lines")}</TableHead>
              <TableHead className="py-2 font-medium">{ctx.t("payment.month")}</TableHead>
              <TableHead className="py-2 text-end font-medium">{ctx.t("payment.amount")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {receipt.lines.map((line) => (
              <TableRow key={`${line.year}-${line.month}-${line.label}`} className="border-b border-border">
                <TableCell className="py-2">{displayName({ fullName: line.label, fullNameAr: line.labelAr }, ctx.locale)}</TableCell>
                <TableCell className="py-2">{formatMonth(line.year, line.month, ctx.locale)}</TableCell>
                <TableCell className="py-2 text-end">{formatMad(line.amountMad, ctx.locale)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="mt-4 text-end text-lg font-semibold">{formatMad(receipt.amountMad, ctx.locale)}</p>
        {receipt.notes ? <p className="mt-3 text-muted-foreground">{receipt.notes}</p> : null}
        <p className="mt-6 text-xs text-muted-foreground">{ctx.t("payment.thanks")}</p>
        <p className="text-xs text-muted-foreground">{ctx.t("payment.printHint")}</p>
      </article>
    </div>
  );
}
