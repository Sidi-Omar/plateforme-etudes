"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { allocateAmount } from "@/lib/core/billing";
import { withUser } from "@/lib/db/client";
import { canManage, requireProfile, unpaidLines } from "../queries";
import { fail, isNextRedirect, reasonOrFail, text } from "./_shared";

export async function savePayment(formData: FormData) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) fail("/payments/new", new Error("forbidden"));
  try {
    const scope = text(formData, "scope");
    const target = text(formData, "target");
    const amount = Number(text(formData, "amount"));
    const method = text(formData, "method") === "transfer" ? "transfer" : "cash";
    const paidOn = text(formData, "paid_on") || ctx.today.iso;
    const selected = new Set(formData.getAll("month").map(String));
    const id = await withUser(ctx.session.userId, async (db) => {
      const lines = (await unpaidLines(db, ctx.today.iso)).filter((line) => {
        const key = `${line.year}-${line.month}`;
        if (!selected.has(key)) return false;
        return scope === "household" ? line.guardianId === target : line.learnerId === target;
      });
      const allocations = allocateAmount(amount, lines);
      const payer = text(formData, "payer_name");
      const establishmentId = lines[0]?.establishmentId || ctx.profile.establishmentId;
      if (payer.length < 2 || !establishmentId) throw new Error("invalid");
      const created = await db.query<{ id: string }>(
        `insert into payments (
           establishment_id, receipt_number, amount_mad, method, paid_on, payer_name,
           guardian_id, learner_id, notes, recorded_by
         ) values ($1,'',$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
        [
          establishmentId,
          amount,
          method,
          paidOn,
          payer,
          scope === "household" ? target : null,
          scope === "individual" ? target : null,
          text(formData, "notes") || null,
          ctx.session.userId,
        ],
      );
      const paymentId = String(created[0].id);
      for (const allocation of allocations) {
        await db.query(
          `insert into payment_allocations (
             payment_id, learner_id, guardian_id, period_year, period_month, amount_mad
           ) values ($1,$2,$3,$4,$5,$6)`,
          [
            paymentId,
            scope === "individual" ? target : null,
            scope === "household" ? target : null,
            allocation.year,
            allocation.month,
            allocation.amountMad,
          ],
        );
      }
      return paymentId;
    });
    revalidatePath("/payments");
    redirect(`/payments/${id}`);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail("/payments/new", error);
  }
}

export async function updatePayment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const back = `/payments/${id}/edit`;
  if (!canManage(ctx.profile.role) || !id) fail("/payments", new Error("forbidden"));
  const amount = Number(text(formData, "amount"));
  const method = text(formData, "method") === "transfer" ? "transfer" : "cash";
  const paidOn = text(formData, "paid_on");
  const payer = text(formData, "payer_name");
  if (!Number.isFinite(amount) || amount <= 0 || payer.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(paidOn)) {
    fail(back, new Error("invalid"));
  }
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update payments
         set amount_mad = $2, method = $3::public.payment_method, paid_on = $4::date, payer_name = $5, notes = $6
         where id = $1 and cancelled_at is null
         returning id`,
        [id, amount, method, paidOn, payer, text(formData, "notes") || null],
      );
      if (!updated.length) throw new Error("forbidden");
      const ids = formData.getAll("allocation_id").map(String);
      for (const allocationId of ids) {
        const year = Number(text(formData, `year_${allocationId}`));
        const month = Number(text(formData, `month_${allocationId}`));
        const part = Number(text(formData, `amount_${allocationId}`));
        if (!Number.isInteger(year) || month < 1 || month > 12 || !Number.isFinite(part) || part <= 0) throw new Error("invalid");
        await db.query(
          `update payment_allocations
           set period_year = $2, period_month = $3, amount_mad = $4
           where id = $1 and payment_id = $5`,
          [allocationId, year, month, part, id],
        );
      }
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/payments");
  redirect(`/payments/${id}`);
}

export async function cancelPayment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  const back = `/payments/${id}`;
  if (!canManage(ctx.profile.role) || !id) fail("/payments", new Error("forbidden"));
  const reason = reasonOrFail(formData, back);
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update payments set cancelled_at = now(), cancel_reason = $2 where id = $1 and cancelled_at is null returning id`,
        [id, reason],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/payments");
  redirect(back);
}

export async function restorePayment(formData: FormData) {
  const ctx = await requireProfile();
  const id = text(formData, "id");
  if (!canManage(ctx.profile.role) || !id) fail("/payments", new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, (db) =>
      db.query(`update payments set cancelled_at = null where id = $1 and cancelled_at is not null`, [id]),
    );
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(`/payments/${id}`, error);
  }
  revalidatePath("/payments");
  redirect(`/payments/${id}`);
}
