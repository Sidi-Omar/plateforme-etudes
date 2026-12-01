import { redirect } from "next/navigation";
import { DataTable } from "@/components/data-table";
import { PageHeader, PrimaryLink } from "@/components/ui-bits";
import { formatMad, formatMonth } from "@/lib/core/dates";
import { sumRemainders } from "@/lib/core/billing";
import { displayName } from "@/lib/names";
import { allowedColumns } from "@/lib/views";
import { canManage, listLearners, listPayments, listUnpaid, requireProfile } from "@/server/queries";
import { listFeeOptions } from "@/server/center-config";
import { financeSummary } from "@/lib/core/finance-summary";
import { FinanceSummaryView } from "@/components/finance-summary";
import { loadView } from "@/server/views";

export default async function PaymentsPage() {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) redirect("/");
  const [unpaid, payments, debtState, paidState, learners, fees] = await Promise.all([
    listUnpaid(),
    listPayments(),
    loadView(ctx.profile, "unpaid"),
    loadView(ctx.profile, "payments"),
    listLearners(),
    listFeeOptions(),
  ]);
  // 1.2.4a: financial synthesis (up to date, late with months, by payment type) above the two lists.
  const centres = new Set(learners.map((learner) => learner.establishmentId));
  const tiers = fees.filter((fee) => centres.has(fee.establishmentId));
  const summary = financeSummary(
    learners.map((learner) => ({
      id: learner.id,
      fullName: learner.fullName,
      fullNameAr: learner.fullNameAr,
      status: learner.status,
      billingMode: learner.billingMode,
      guardianId: learner.guardianId,
      feeTierId: learner.feeTierId ?? null,
      monthlyFeeMad: learner.monthlyFeeMad,
    })),
    tiers,
    unpaid,
  );
  const monthNames: Record<string, string> = {};
  for (const line of summary.late.flatMap((learner) => learner.months)) {
    monthNames[`${line.year}-${line.month}`] = formatMonth(line.year, line.month, ctx.locale);
  }
  const amounts: Record<string, string> = {};
  for (const learner of summary.late) amounts[learner.id] = formatMad(learner.remainderMad, ctx.locale);
  for (const tier of tiers) amounts[`tier:${tier.id}`] = formatMad(tier.amountMad, ctx.locale);
  const grouped = new Map<string, typeof unpaid>();
  for (const line of unpaid) {
    const key = `${line.scope}:${line.learnerId ?? line.guardianId}`;
    grouped.set(key, [...(grouped.get(key) ?? []), line]);
  }
  const debtColumns = allowedColumns("unpaid", ctx.profile.role).map((column) => ({
    id: column.id,
    label: ctx.t(`view.col.${column.id}`),
  }));
  const paidColumns = allowedColumns("payments", ctx.profile.role).map((column) => ({
    id: column.id,
    label: ctx.t(`view.col.${column.id}`),
  }));
  return (
    <div>
      <PageHeader
        title={ctx.t("payment.title")}
        action={
          <PrimaryLink href="/payments/new">{ctx.t("payment.new")}</PrimaryLink>
        }
      />
      <FinanceSummaryView summary={summary} tiers={tiers} monthNames={monthNames} amounts={amounts} />
      <p className="mb-4 text-sm">
        {ctx.t("payment.totalUnpaid")}: <strong>{formatMad(sumRemainders(unpaid), ctx.locale)}</strong>
      </p>
      <h2 className="mb-3 font-semibold">{ctx.t("payment.unpaid")}</h2>
      <DataTable
        screen="unpaid"
        path="/payments"
        columns={debtColumns}
        visible={debtState.columns}
        sortKey={debtState.sortKey}
        sortDir={debtState.sortDir}
        pageSize={debtState.pageSize}
        views={debtState.views}
        filterValues={debtState.filters}
        filters={[
          {
            id: "scope",
            label: ctx.t("view.col.scope"),
            options: [
              { value: "individual", label: ctx.t("learner.individual") },
              { value: "household", label: ctx.t("learner.household") },
            ],
          },
        ]}
        rows={[...grouped.entries()].map(([key, lines]) => ({
          id: key,
          href: `/payments/new?scope=${lines[0].scope}&target=${lines[0].learnerId ?? lines[0].guardianId}`,
          match: { scope: lines[0].scope },
          cells: {
            name: displayName({ fullName: lines[0].label, fullNameAr: lines[0].labelAr }, ctx.locale),
            months: lines.map((line) => formatMonth(line.year, line.month, ctx.locale)).join(" · "),
            remainder: formatMad(sumRemainders(lines), ctx.locale),
            scope: ctx.t(lines[0].scope === "household" ? "learner.household" : "learner.individual"),
          },
        }))}
      />
      <h2 className="mb-3 mt-8 font-semibold">{ctx.t("payment.history")}</h2>
      <DataTable
        screen="payments"
        path="/payments"
        columns={paidColumns}
        visible={paidState.columns}
        sortKey={paidState.sortKey}
        sortDir={paidState.sortDir}
        pageSize={paidState.pageSize}
        views={paidState.views}
        filterValues={paidState.filters}
        filters={[
          {
            id: "status",
            label: ctx.t("common.status"),
            options: [
              { value: "open", label: ctx.t("teacher.active") },
              { value: "cancelled", label: ctx.t("life.archived") },
            ],
          },
          {
            id: "method",
            label: ctx.t("payment.method"),
            options: [
              { value: "cash", label: ctx.t("payment.cash") },
              { value: "transfer", label: ctx.t("payment.transfer") },
            ],
          },
        ]}
        rows={payments.map((payment) => ({
          id: payment.id,
          href: `/payments/${payment.id}`,
          match: { status: payment.cancelled ? "cancelled" : "open", method: payment.method },
          cells: {
            receipt: payment.receiptNumber,
            payer: payment.payerName,
            amount: formatMad(payment.amountMad, ctx.locale),
            date: payment.paidOn,
            method: ctx.t(payment.method === "cash" ? "payment.cash" : "payment.transfer"),
            status: payment.cancelled ? ctx.t("life.archived") : ctx.t("teacher.active"),
          },
        }))}
      />
    </div>
  );
}
