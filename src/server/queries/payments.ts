import { unpaidHousehold, unpaidIndividual, type PaySlice, type UnpaidLine } from "@/lib/core/billing";
import type { Db } from "@/lib/db/client";
import { withUser } from "@/lib/db/client";
import { asDate, asNumber, asText } from "@/lib/db/map";
import type { Learner, PaymentRow } from "@/lib/types";
import { read, requireProfile } from "./context";
import { LEARNER_SQL, learnerOf } from "./shared";

export async function unpaidLines(
  db: Db,
  asOf: string,
): Promise<(UnpaidLine & { label: string; labelAr: string; establishmentId: string })[]> {
  const learners = await db.query(`${LEARNER_SQL} order by l.full_name_ar`);
  const mapped = learners.map(learnerOf);
  const allocations = await db.query<PaySlice & { learner_id: string | null; guardian_id: string | null; period_year: number; period_month: number; amount_mad: number }>(
    `select a.learner_id, a.guardian_id, a.period_year, a.period_month, a.amount_mad
     from payment_allocations a
     join payments p on p.id = a.payment_id
     where p.cancelled_at is null`,
  );
  const payments: PaySlice[] = allocations.map((row) => ({
    learnerId: asText(row.learner_id),
    guardianId: asText(row.guardian_id),
    year: asNumber(row.period_year),
    month: asNumber(row.period_month),
    amountMad: asNumber(row.amount_mad),
  }));
  const lines: (UnpaidLine & { label: string; labelAr: string; establishmentId: string })[] = [];
  const households = new Map<string, Learner[]>();
  for (const learner of mapped) {
    if (learner.billingMode === "household" && learner.guardianId) {
      const list = households.get(learner.guardianId) ?? [];
      list.push(learner);
      households.set(learner.guardianId, list);
      continue;
    }
    for (const line of unpaidIndividual({
      learnerId: learner.id,
      monthlyFeeMad: learner.monthlyFeeMad,
      enrollmentDate: learner.enrollmentDate,
      leftOn: learner.leftOn,
      asOf,
      payments,
    })) {
      lines.push({ ...line, label: learner.fullName, labelAr: learner.fullNameAr, establishmentId: learner.establishmentId });
    }
  }
  for (const [guardianId, children] of households) {
    const fee = children[0]?.householdFeeMad ?? 0;
    for (const line of unpaidHousehold({
      guardianId,
      monthlyFeeMad: fee,
      children: children.map((child) => ({ enrollmentDate: child.enrollmentDate, leftOn: child.leftOn })),
      asOf,
      payments,
    })) {
      lines.push({
        ...line,
        label: children[0]?.guardianName ?? "",
        labelAr: children[0]?.guardianNameAr ?? children[0]?.guardianName ?? "",
        establishmentId: children[0]?.establishmentId ?? "",
      });
    }
  }
  return lines;
}

export async function listUnpaid() {
  const ctx = await requireProfile();
  return withUser(ctx.session.userId, (db) => unpaidLines(db, ctx.today.iso));
}

export async function listPayments(): Promise<PaymentRow[]> {
  return read(async (db) => {
    const rows = await db.query(
      `select id, receipt_number, amount_mad, method, paid_on, payer_name, cancelled_at, cancel_reason
       from payments order by paid_on desc, created_at desc limit 40`,
    );
    return rows.map(paymentRow);
  });
}

function paymentRow(row: Record<string, unknown>): PaymentRow {
  return {
    id: String(row.id),
    receiptNumber: String(row.receipt_number),
    amountMad: asNumber(row.amount_mad),
    method: String(row.method) as PaymentRow["method"],
    paidOn: asDate(row.paid_on) ?? "",
    payerName: String(row.payer_name ?? ""),
    cancelled: row.cancelled_at != null,
    cancelReason: asText(row.cancel_reason),
  };
}

export async function paymentsForSubject(filter: { learnerId?: string; guardianId?: string }) {
  return read(async (db) => {
    const rows = await db.query(
      `select distinct p.id, p.receipt_number, p.amount_mad, p.method, p.paid_on, p.payer_name, p.cancelled_at, p.cancel_reason
       from payments p
       left join payment_allocations a on a.payment_id = p.id
       where ($1::uuid is not null and (p.learner_id = $1 or a.learner_id = $1))
          or ($2::uuid is not null and (p.guardian_id = $2 or a.guardian_id = $2))
       order by p.paid_on desc
       limit 40`,
      [filter.learnerId ?? null, filter.guardianId ?? null],
    );
    return rows.map(paymentRow);
  });
}

export async function getReceipt(id: string) {
  return read(async (db) => {
    const payments = await db.query(
      `select p.*, e.name as establishment_name, e.name_ar as establishment_name_ar, e.city, e.logo_path
       from payments p
       join establishments e on e.id = p.establishment_id
       where p.id = $1`,
      [id],
    );
    const payment = payments[0];
    if (!payment) return null;
    const lines = await db.query(
      `select a.period_year, a.period_month, a.amount_mad, a.learner_id, a.guardian_id,
              l.full_name as learner_name, l.full_name_ar as learner_name_ar,
              g.full_name as guardian_name, g.full_name_ar as guardian_name_ar
       from payment_allocations a
       left join learners l on l.id = a.learner_id
       left join guardians g on g.id = a.guardian_id
       where a.payment_id = $1
       order by a.period_year, a.period_month`,
      [id],
    );
    return {
      id: String(payment.id),
      receiptNumber: String(payment.receipt_number),
      amountMad: asNumber(payment.amount_mad),
      method: String(payment.method) as PaymentRow["method"],
      paidOn: asDate(payment.paid_on) ?? "",
      payerName: String(payment.payer_name),
      notes: asText(payment.notes),
      cancelled: payment.cancelled_at != null,
      cancelReason: asText(payment.cancel_reason),
      establishmentName: String(payment.establishment_name),
      establishmentNameAr: asText(payment.establishment_name_ar),
      city: asText(payment.city),
      establishmentId: String(payment.establishment_id),
      logoPath: payment.logo_path === "logo.png" || payment.logo_path === "logo.svg" ? String(payment.logo_path) : null,
      lines: lines.map((row) => ({
        year: asNumber(row.period_year),
        month: asNumber(row.period_month),
        amountMad: asNumber(row.amount_mad),
        label: String(row.learner_name ?? row.guardian_name ?? ""),
        labelAr: String(row.learner_name_ar ?? row.guardian_name_ar ?? row.guardian_name ?? ""),
      })),
    };
  });
}

export async function getPayment(id: string) {
  return read(async (db) => {
    const payments = await db.query(
      `select id, receipt_number, amount_mad, method, paid_on, payer_name, notes, cancelled_at
       from payments where id = $1`,
      [id],
    );
    const payment = payments[0];
    if (!payment) return null;
    const lines = await db.query(
      `select id, period_year, period_month, amount_mad from payment_allocations where payment_id = $1 order by period_year, period_month`,
      [id],
    );
    return {
      id: String(payment.id),
      receiptNumber: String(payment.receipt_number),
      amountMad: asNumber(payment.amount_mad),
      method: String(payment.method) as "cash" | "transfer",
      paidOn: asDate(payment.paid_on) ?? "",
      payerName: String(payment.payer_name),
      notes: asText(payment.notes),
      cancelled: payment.cancelled_at != null,
      lines: lines.map((row) => ({
        id: String(row.id),
        year: asNumber(row.period_year),
        month: asNumber(row.period_month),
        amountMad: asNumber(row.amount_mad),
      })),
    };
  });
}
