"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createHash, randomBytes } from "node:crypto";
import { withOwner, withUser } from "@/lib/db/client";
import { sealHomeToken } from "@/lib/home-link-seal";
import { groupHomeRevisions, isDuplicateHomeDeclaration } from "@/modules/quran/home-revision";
import { canWriteDirectory, requireProfile } from "../queries";
import { fail, isNextRedirect, text } from "./_shared";
import { homeProgress, revisableHizbs } from "../queries/home-progress";

export async function acceptHomeLink(formData: FormData) {
  const token = text(formData, "token");
  if (!/^[0-9a-f]{64}$/.test(token)) redirect("/");
  const rows = await withOwner((db) =>
    db.query<{ accept_home_link: string }>(`select public.accept_home_link($1) as accept_home_link`, [token]),
  );
  const status = rows[0]?.accept_home_link ?? "invalid";
  if (status !== "ok") redirect(`/r/${token}?error=${status}`);
  redirect(`/r/${token}`);
}

function homeToken() {
  const token = randomBytes(32).toString("hex");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}

async function mintHomeLink(userId: string, learnerId: string) {
  const { token, hash } = homeToken();
  // Access check under RLS (director or the learner's teacher). The insert itself
  // uses the owner role so teachers can mint without seeing token hashes.
  const row = await withUser(userId, async (db) => {
    const rows = await db.query<{ establishment_id: string; enabled: boolean }>(
      `select l.establishment_id, coalesce(s.home_revisions_enabled, true) as enabled
       from learners l
       left join level_settings s on s.establishment_id = l.establishment_id
       where l.id = $1`,
      [learnerId],
    );
    return rows[0] ?? null;
  });
  if (!row) throw new Error("forbidden");
  if (row.enabled === false) throw new Error("home_off");
  await withOwner((db) =>
    db.query(
      `insert into home_revision_links (learner_id, establishment_id, token_hash, token_sealed, active)
       values ($1, $2, $3, $4, true)
       on conflict (learner_id) do update
         set token_hash = excluded.token_hash, token_sealed = excluded.token_sealed, active = true, rotated_at = now()
       returning learner_id`,
      [learnerId, row.establishment_id, hash, sealHomeToken(token)],
    ),
  );
  return token;
}

export async function saveHomeLink(formData: FormData) {
  const ctx = await requireProfile();
  const learnerId = text(formData, "learner_id");
  const back = `/learners/${learnerId}?tab=profil`;
  if (!canWriteDirectory(ctx.profile.role) || !learnerId) fail(`/learners/${learnerId}`, new Error("forbidden"));
  try {
    // 1.5.6: the link is shown again from its sealed copy; it no longer travels in the address bar.
    await mintHomeLink(ctx.session.userId, learnerId);
    revalidatePath(`/learners/${learnerId}`);
    redirect(back);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
}

export async function renewHomeLink(formData: FormData) {
  return saveHomeLink(formData);
}

export async function revokeHomeLink(formData: FormData) {
  const ctx = await requireProfile();
  const learnerId = text(formData, "learner_id");
  const back = `/learners/${learnerId}?tab=profil`;
  if (!canWriteDirectory(ctx.profile.role) || !learnerId) fail(`/learners/${learnerId}`, new Error("forbidden"));
  try {
    const visible = await withUser(ctx.session.userId, async (db) => {
      const rows = await db.query(`select id from learners where id = $1`, [learnerId]);
      return rows.length > 0;
    });
    if (!visible) throw new Error("forbidden");
    const updated = await withOwner((db) =>
      db.query(`update home_revision_links set active = false where learner_id = $1 returning learner_id`, [learnerId]),
    );
    if (!updated.length) throw new Error("forbidden");
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(`/learners/${learnerId}`, error);
  }
  revalidatePath(`/learners/${learnerId}`);
  redirect(`${back}&link=1`);
}

export async function validateHomeRevision(formData: FormData) {
  const ctx = await requireProfile();
  const ids = formData.getAll("id").map(String).filter((value) => /^[0-9a-f-]{36}$/i.test(value));
  const group = text(formData, "group");
  const q = text(formData, "q");
  const params = new URLSearchParams();
  if (/^[0-9a-f-]{36}$/i.test(group)) params.set("group", group);
  if (q) params.set("q", q);
  const qs = params.toString();
  const back = qs ? `/home-revisions?${qs}` : "/home-revisions";
  if (!canWriteDirectory(ctx.profile.role) || !ids.length) fail(back, new Error("forbidden"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      const updated = await db.query(
        `update quran_evaluations
         set home_status = 'confirmed'
         where id = any($1::uuid[]) and declared_at_home and home_status = 'pending'
         returning id`,
        [ids],
      );
      if (!updated.length) throw new Error("forbidden");
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/home-revisions");
  revalidatePath("/follow");
  revalidatePath("/audit");
  redirect(`${back}${qs ? "&" : "?"}saved=1`);
}

export async function reviewHomeRevision(formData: FormData) {
  const ctx = await requireProfile();
  const ids = formData.getAll("id").map(String).filter((value) => /^[0-9a-f-]{36}$/i.test(value));
  const groupId = text(formData, "group_id");
  const date = text(formData, "date");
  const rawDecision = text(formData, "decision");
  const decision = rawDecision === "correct" ? "corrected" : rawDecision === "reject" ? "rejected" : "confirmed";
  const back = `/sessions?group=${groupId}&date=${date}`;
  if (!ids.length) fail(back, new Error("invalid"));
  try {
    await withUser(ctx.session.userId, async (db) => {
      if (decision === "confirmed" || decision === "rejected") {
        const updated = await db.query(
          `update quran_evaluations
           set home_status = $2
           where id = any($1::uuid[]) and declared_at_home and home_status = 'pending'
           returning id`,
          [ids, decision],
        );
        if (!updated.length) throw new Error("forbidden");
        return;
      }
      for (const id of ids) {
      const current = await db.query<{ validates: boolean; establishment_id: string }>(
        `select g.validates, e.establishment_id
         from quran_evaluations e
         join evaluation_grades g on g.id = e.grade_id
         where e.id = $1 and e.declared_at_home and e.home_status = 'pending'`,
        [id],
      );
      const row = current[0];
      if (!row) throw new Error("forbidden");
      const nextValue = row.validates ? 1 : 4;
      const updated = await db.query(
        `update quran_evaluations e
         set home_status = 'corrected',
             grade_id = (
               select g.id from evaluation_grades g
               where g.establishment_id = e.establishment_id and g.value = $2
               order by g.sort_order
               limit 1
             )
         where e.id = $1 and e.declared_at_home and e.home_status = 'pending'
         returning e.id`,
        [id, nextValue],
      );
      if (!updated.length) throw new Error("forbidden");
      }
    });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    fail(back, error);
  }
  revalidatePath("/sessions");
  revalidatePath("/follow");
  redirect(`${back}&home=1`);
}

export async function declareHomeRevision(formData: FormData) {
  const token = text(formData, "token");
  if (!/^[0-9a-f]{64}$/.test(token)) redirect("/login");
  const back = `/r/${token}`;
  const onDate = text(formData, "on_date");
  const hizbFrom = Number(text(formData, "hizb_from"));
  const hizbTo = Number(text(formData, "hizb_to"));
  const known: number[] = [];
  if (Number.isInteger(hizbFrom) && Number.isInteger(hizbTo) && hizbFrom >= 1 && hizbTo <= 60 && hizbFrom <= hizbTo) {
    for (let hizb = hizbFrom; hizb <= hizbTo; hizb += 1) {
      if (formData.get(`mark_${hizb}`) !== "review") known.push(hizb);
    }
  }
  const note = text(formData, "note").slice(0, 280);
  try {
    const recentRows = await withOwner((db) =>
      db.query<{ evaluated_on: string; hizb: number; created_at: string | Date }>(
        `select evaluated_on, hizb, created_at from public.list_home_revisions_for_token($1)`,
        [token],
      ),
    );
    const recent = groupHomeRevisions(
      recentRows.map((row, index) => ({
        id: String(index),
        learnerId: "self",
        on: String(row.evaluated_on).slice(0, 10),
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ""),
        hizb: Number(row.hizb),
        note: null,
        status: "pending",
      })),
    ).map((batch) => ({ on: batch.on, createdAt: batch.createdAt, hizbs: batch.hizbs }));
    if (
      Number.isInteger(hizbFrom) &&
      Number.isInteger(hizbTo) &&
      isDuplicateHomeDeclaration(recent, { on: onDate, from: hizbFrom, to: hizbTo })
    ) {
      redirect(`${back}?sent=1`);
    }
    // 1.6.11: one home declaration per day; a second one for the same date is refused with a thank-you message.
    if (recent.some((batch) => batch.on === onDate)) redirect(`${back}?error=dayDone`);
    const rows = await withOwner((db) =>
      db.query<{ status: string }>(
        `select public.declare_home_revision($1, $2::date, $3, $4, $5::int[], $6) as status`,
        [token, onDate, hizbFrom, hizbTo, known, note],
      ),
    );
    const status = rows[0]?.status ?? "invalid";
    if (status !== "ok") redirect(`${back}?error=${status}`);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    redirect(`${back}?error=invalid`);
  }
  redirect(`${back}?sent=1`);
}

/**
 * 1.5.0: home revision picked on the 60-hizb map, by quarter, half or whole hizb.
 * Only hizbs the learner has acquired (at the centre or before enrolment) are accepted.
 */
export async function declareHomeUnits(formData: FormData) {
  const token = text(formData, "token");
  if (!/^[0-9a-f]{64}$/.test(token)) redirect("/login");
  const back = `/r/${token}`;
  const onDate = text(formData, "on_date");
  const size = Number(text(formData, "unit_size"));
  const starts = [...new Set(formData.getAll("u").map((value) => Number(value)))]
    .filter((value) => Number.isInteger(value))
    .sort((a, b) => a - b);
  const note = text(formData, "note").slice(0, 280);
  if (![2, 4, 8].includes(size) || starts.length === 0) redirect(`${back}?error=range`);
  try {
    const progress = await homeProgress(token);
    if (progress.status !== "ok") redirect(`${back}?error=${progress.reason}`);
    const allowed = new Set(revisableHizbs(progress.board));
    const hizbs = [...new Set(starts.map((start) => Math.ceil(start / 8)))];
    if (hizbs.some((hizb) => !allowed.has(hizb))) redirect(`${back}?error=range`);

    // A double tap on « Envoyer » within 30 s with the same date and hizbs is ignored (as in 1.4.0).
    const recentRows = await withOwner((db) =>
      db.query<{ evaluated_on: string; hizb: number; created_at: string | Date }>(
        `select evaluated_on, hizb, created_at from public.list_home_revisions_for_token($1)`,
        [token],
      ),
    );
    const now = Date.now();
    const recent = groupHomeRevisions(
      recentRows.map((row, index) => ({
        id: String(index),
        learnerId: "self",
        on: String(row.evaluated_on).slice(0, 10),
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ""),
        hizb: Number(row.hizb),
        note: null,
        status: "pending",
      })),
    );
    const same = (a: number[], b: number[]) => a.length === b.length && a.every((value, index) => value === b[index]);
    const wanted = [...hizbs].sort((a, b) => a - b);
    if (recent.some((batch) => batch.on === onDate && now - Date.parse(batch.createdAt) < 30_000 && same([...batch.hizbs].sort((a, b) => a - b), wanted))) {
      redirect(`${back}?sent=1`);
    }
    // 1.6.11: one home declaration per day; a second one for the same date is refused with a thank-you message.
    if (recent.some((batch) => batch.on === onDate)) redirect(`${back}?error=dayDone`);

    const rows = await withOwner((db) =>
      db.query<{ status: string }>(
        `select public.declare_home_revision_units($1, $2::date, $3, $4::int[], $5) as status`,
        [token, onDate, size, starts, note],
      ),
    );
    const status = rows[0]?.status ?? "invalid";
    if (status !== "ok") redirect(`${back}?error=${status}`);
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    redirect(`${back}?error=invalid`);
  }
  redirect(`${back}?sent=1`);
}
