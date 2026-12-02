import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ADMIN = "20000000-0000-4000-8000-000000000002";
const KHALID = "20000000-0000-4000-8000-000000000003";
const TEACHER2 = "20000000-0000-4000-8000-000000000004";
const EST = "10000000-0000-4000-8000-000000000001";
const YOUSSEF = "40000000-0000-4000-8000-000000000001";
const MARYAM = "40000000-0000-4000-8000-000000000003";
const OMAR = "40000000-0000-4000-8000-000000000002";
const PARENT = "21000000-0000-4000-8000-0000000000c1";
const TOKEN_Y = "ab".repeat(32);
const TOKEN_M = "cd".repeat(32);
const TOKEN_BAD = "ee".repeat(32);
const TOKEN_NEXT = "ff".repeat(32);
const TOKEN_RENEW = "12".repeat(32);
const ABDER = "40000000-0000-4000-8000-000000000005";
const FATIMA = "40000000-0000-4000-8000-000000000004";
const TOKEN_AHMED = "34".repeat(32);
const TOKEN_RATE = "56".repeat(32);

let db: PGlite;

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

async function asUser<T extends Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await tx.query(`set local role authenticated`);
    const result = await tx.query<T>(sql, params);
    return result.rows;
  });
}

async function asAnon<T extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query(`set local role anon`);
    const result = await tx.query<T>(sql, params);
    return result.rows;
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(readFileSync(resolve("supabase/bootstrap-local.sql"), "utf8"));
  for (const file of readdirSync(resolve("supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(resolve("supabase/migrations", file), "utf8"));
  }
  await db.exec(`
    insert into auth.users (id, email, encrypted_password, email_confirmed_at) values
      ('20000000-0000-4000-8000-000000000001', 'super@demo.local', 'x', now()),
      ('${ADMIN}', 'admin@demo.local', 'x', now()),
      ('${KHALID}', 'teacher@demo.local', 'x', now()),
      ('${TEACHER2}', 'teacher2@demo.local', 'x', now()),
      ('${PARENT}', 'parent.home@demo.local', 'x', now())
  `);
  await db.exec(readFileSync(resolve("supabase/seed-public.sql"), "utf8"));
  await db.exec(readFileSync(resolve("supabase/seed-pedagogy.sql"), "utf8"));
  await db.exec(`
    insert into public.profiles (id, establishment_id, role, full_name, full_name_ar)
    values ('${PARENT}', '${EST}', 'guardian', 'Parent Youssef', 'ولي يوسف');
    update public.guardians set profile_id = '${PARENT}' where id = '30000000-0000-4000-8000-000000000001';
  `);
  await db.query(
    `insert into public.home_revision_links (learner_id, establishment_id, token_hash, active, consent_at) values
      ($1, $3, $4, true, now()),
      ($2, $3, $5, true, now())`,
    [YOUSSEF, MARYAM, EST, sha256(TOKEN_Y), sha256(TOKEN_M)],
  );
}, 120000);

describe("home revision links", () => {
  it("hashes with sha256 and never stores the token", async () => {
    const empty = await db.query<{ h: string }>(`select private.sha256_hex('') as h`);
    expect(empty.rows[0].h).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(empty.rows[0].h).toBe(sha256(""));
    const stored = await db.query<{ token_hash: string }>(
      `select token_hash from home_revision_links where learner_id = $1`,
      [YOUSSEF],
    );
    expect(stored.rows[0].token_hash).toBe(sha256(TOKEN_Y));
    expect(stored.rows[0].token_hash).not.toBe(TOKEN_Y);
    expect(Buffer.from(TOKEN_Y, "hex")).toHaveLength(32);
  });

  it("rejects an unknown token and does not insert", async () => {
    const before = await db.query<{ n: string }>(`select count(*)::text as n from quran_evaluations where declared_at_home`);
    const lookup = await asAnon<{ status: string; given_name: string | null }>(
      `select status, given_name from public.home_revision_lookup($1)`,
      [TOKEN_BAD],
    );
    expect(lookup).toEqual([{ status: "invalid", given_name: null }]);
    const declared = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-10-20'::date, 1, 1, array[1]::int[]) as status`,
      [TOKEN_BAD],
    );
    expect(declared[0].status).toBe("invalid");
    const after = await db.query<{ n: string }>(`select count(*)::text as n from quran_evaluations where declared_at_home`);
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it("lets the token add revisions for that learner only, and shows just the given name", async () => {
    const lookup = await asAnon<{ status: string; given_name: string; given_name_ar: string }>(
      `select status, given_name, given_name_ar from public.home_revision_lookup($1)`,
      [TOKEN_Y],
    );
    expect(lookup[0]).toEqual({ status: "ok", given_name: "Youssef", given_name_ar: "يوسف" });
    expect(JSON.stringify(lookup[0])).not.toContain("Benali");
    expect(JSON.stringify(lookup[0])).not.toContain("بنعلي");
    const declared = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-10-20'::date, 1, 3, array[1, 3]::int[]) as status`,
      [TOKEN_Y],
    );
    expect(declared[0].status).toBe("ok");
    const rows = await db.query<{ learner_id: string; unit_start: number; validates: boolean; home_status: string }>(
      `select e.learner_id::text, e.unit_start, g.validates, e.home_status
       from quran_evaluations e
       join evaluation_grades g on g.id = e.grade_id
       where e.declared_at_home and e.evaluated_on = '2026-10-20'
       order by e.unit_start`,
    );
    expect(rows.rows.map((row) => row.learner_id)).toEqual([YOUSSEF, YOUSSEF, YOUSSEF]);
    expect(rows.rows.map((row) => [row.unit_start, row.validates, row.home_status])).toEqual([
      [1, true, "pending"],
      [9, false, "pending"],
      [17, true, "pending"],
    ]);
    await expect(asAnon(`select full_name from learners`)).rejects.toThrow(/permission denied/i);
    await expect(asAnon(`select token_hash from home_revision_links`)).rejects.toThrow(/permission denied/i);
    await expect(asAnon(`select id from quran_evaluations`)).rejects.toThrow(/permission denied/i);
    await expect(asAnon(`select id from payments`)).rejects.toThrow(/permission denied/i);
    await expect(
      asAnon(
        `insert into quran_evaluations (learner_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id, declared_at_home, home_status)
         select $1, '2026-10-20', 'revision', 'athman', 8, 1, 8, id, true, 'pending'
         from evaluation_grades where establishment_id = $2 and value = 4 limit 1`,
        [YOUSSEF, EST],
      ),
    ).rejects.toThrow(/permission denied/i);
  });

  it("isolates learners, parents, and teachers", async () => {
    const other = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-10-19'::date, 1, 1, array[1]::int[]) as status`,
      [TOKEN_M],
    );
    expect(other[0].status).toBe("ok");
    const maryamRows = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations where learner_id = $1 and declared_at_home and evaluated_on = '2026-10-19'`,
      [MARYAM],
    );
    expect(maryamRows.rows[0].n).toBe("1");
    const seen = await asUser<{ learner_id: string }>(
      PARENT,
      `select learner_id::text from quran_evaluations where declared_at_home`,
    );
    expect(new Set(seen.map((row) => row.learner_id))).toEqual(new Set([YOUSSEF]));
    const hidden = await asUser(PARENT, `select id from learners where id = $1`, [MARYAM]);
    expect(hidden).toEqual([]);
    await expect(
      asUser(
        PARENT,
        `insert into quran_evaluations (learner_id, evaluated_on, kind, portion_mode, unit_denominator, unit_start, unit_end, grade_id, declared_at_home, home_status)
         select $1, '2026-10-20', 'revision', 'athman', 8, 25, 32, id, true, 'pending'
         from evaluation_grades where establishment_id = $2 and value = 4 limit 1`,
        [YOUSSEF, EST],
      ),
    ).rejects.toThrow(/row-level security/i);
    const pending = await db.query<{ id: string; unit_start: number }>(
      `select id::text, unit_start from quran_evaluations
       where learner_id = $1 and declared_at_home and home_status = 'pending'
       order by unit_start`,
      [YOUSSEF],
    );
    const confirmed = await asUser<{ id: string }>(
      KHALID,
      `update quran_evaluations set home_status = 'confirmed' where id = $1 returning id::text`,
      [pending.rows[0].id],
    );
    expect(confirmed).toHaveLength(1);
    const outsider = await asUser(
      TEACHER2,
      `update quran_evaluations set home_status = 'confirmed' where id = $1 returning id`,
      [pending.rows[1].id],
    );
    expect(outsider).toEqual([]);
    const maryam = await db.query<{ id: string }>(
      `select id::text from quran_evaluations where learner_id = $1 and declared_at_home limit 1`,
      [MARYAM],
    );
    const notHis = await asUser(
      KHALID,
      `update quran_evaluations set home_status = 'confirmed' where id = $1 returning id`,
      [maryam.rows[0].id],
    );
    expect(notHis).toEqual([]);
    await expect(
      asUser(
        KHALID,
        `update quran_evaluations set home_status = 'corrected', unit_start = 9 where id = $1 returning id`,
        [pending.rows[2].id],
      ),
    ).rejects.toThrow(/home_review_locked/);
    const parentWrite = await asUser(
      PARENT,
      `update quran_evaluations set home_status = 'confirmed' where id = $1 returning id`,
      [pending.rows[1].id],
    );
    expect(parentWrite).toEqual([]);
    const hashes = await asUser(KHALID, `select token_hash from home_revision_links`);
    expect(hashes).toEqual([]);
    await expect(
      asUser(
        KHALID,
        `insert into home_revision_links (learner_id, establishment_id, token_hash) values ($1, $2, $3)`,
        [OMAR, EST, sha256(TOKEN_NEXT)],
      ),
    ).rejects.toThrow(/row-level security/i);
    const minted = await asUser<{ learner_id: string }>(
      ADMIN,
      `insert into home_revision_links (learner_id, establishment_id, token_hash)
       values ($1, $2, $3) returning learner_id::text`,
      [OMAR, EST, sha256(TOKEN_NEXT)],
    );
    expect(minted).toHaveLength(1);
  });

  it("requires consent before a declaration and records it once", async () => {
    await db.query(
      `insert into home_revision_links (learner_id, establishment_id, token_hash, active)
       values ($1, $2, $3, true)`,
      [ABDER, EST, sha256(TOKEN_AHMED)],
    );
    const before = await asAnon<{ status: string; consented: boolean }>(
      `select status, consented from public.home_revision_lookup($1)`,
      [TOKEN_AHMED],
    );
    expect(before[0]).toEqual({ status: "ok", consented: false });
    const blocked = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-10-18'::date, 2, 2, array[2]::int[]) as status`,
      [TOKEN_AHMED],
    );
    expect(blocked[0].status).toBe("consent");
    const accepted = await asAnon<{ status: string }>(`select public.accept_home_link($1) as status`, [TOKEN_AHMED]);
    expect(accepted[0].status).toBe("ok");
    const after = await asAnon<{ status: string; consented: boolean }>(
      `select status, consented from public.home_revision_lookup($1)`,
      [TOKEN_AHMED],
    );
    expect(after[0]).toEqual({ status: "ok", consented: true });
    const declared = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-10-18'::date, 2, 2, array[2]::int[]) as status`,
      [TOKEN_AHMED],
    );
    expect(declared[0].status).toBe("ok");
  });

  it("stops a link after forty requests in the same hour", async () => {
    await db.query(
      `insert into home_revision_links (learner_id, establishment_id, token_hash, active, consent_at)
       values ($1, $2, $3, true, now())`,
      [FATIMA, EST, sha256(TOKEN_RATE)],
    );
    for (let n = 0; n < 40; n += 1) {
      const row = await asAnon<{ status: string }>(`select status from public.home_revision_lookup($1)`, [TOKEN_RATE]);
      expect(row[0].status).toBe("ok");
    }
    const limited = await asAnon<{ status: string }>(`select status from public.home_revision_lookup($1)`, [TOKEN_RATE]);
    expect(limited[0].status).toBe("rate");
  });

  it("stops a revoked token, a replaced token, a future date, a bad range, and the daily cap", async () => {
    await db.query(`update home_revision_links set active = false where learner_id = $1`, [MARYAM]);
    const revoked = await asAnon<{ status: string; given_name: string | null }>(
      `select status, given_name from public.home_revision_lookup($1)`,
      [TOKEN_M],
    );
    expect(revoked[0]).toEqual({ status: "revoked", given_name: null });
    const blocked = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-10-19'::date, 2, 2, array[2]::int[]) as status`,
      [TOKEN_M],
    );
    expect(blocked[0].status).toBe("revoked");
    const before = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations where learner_id = $1 and declared_at_home`,
      [MARYAM],
    );
    expect(before.rows[0].n).toBe("1");

    await db.query(`update home_revision_links set token_hash = $2, active = true, rotated_at = now() where learner_id = $1`, [
      YOUSSEF,
      sha256(TOKEN_RENEW),
    ]);
    const stale = await asAnon<{ status: string }>(`select status from public.home_revision_lookup($1)`, [TOKEN_Y]);
    expect(stale[0].status).toBe("invalid");
    const fresh = await asAnon<{ status: string; given_name: string }>(
      `select status, given_name from public.home_revision_lookup($1)`,
      [TOKEN_RENEW],
    );
    expect(fresh[0]).toMatchObject({ status: "ok", given_name: "Youssef" });

    const future = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2099-01-01'::date, 1, 1, array[1]::int[]) as status`,
      [TOKEN_RENEW],
    );
    expect(future[0].status).toBe("future");
    for (const [from, to, known] of [
      [0, 1, [1]],
      [1, 61, [1]],
      [5, 4, [5]],
      [1, 2, [9]],
    ] as const) {
      const range = await asAnon<{ status: string }>(
        `select public.declare_home_revision($1, '2026-08-01'::date, $2, $3, $4::int[]) as status`,
        [TOKEN_RENEW, from, to, known],
      );
      expect(range[0].status).toBe("range");
    }

    for (let n = 0; n < 20; n += 1) {
      const ok = await asAnon<{ status: string }>(
        `select public.declare_home_revision($1, '2026-08-02'::date, 4, 4, array[4]::int[]) as status`,
        [TOKEN_RENEW],
      );
      expect(ok[0].status).toBe("ok");
    }
    const capped = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-08-02'::date, 4, 4, array[4]::int[]) as status`,
      [TOKEN_RENEW],
    );
    expect(capped[0].status).toBe("limit");
    const day = await db.query<{ n: string }>(
      `select count(*)::text as n from quran_evaluations
       where learner_id = $1 and declared_at_home and evaluated_on = '2026-08-02'`,
      [YOUSSEF],
    );
    expect(day.rows[0].n).toBe("20");

    await db.query(`update level_settings set home_revisions_enabled = false where establishment_id = $1`, [EST]);
    const disabled = await asAnon<{ status: string; given_name: string | null }>(
      `select status, given_name from public.home_revision_lookup($1)`,
      [TOKEN_RENEW],
    );
    expect(disabled[0]).toEqual({ status: "disabled", given_name: null });
    const refused = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-08-03'::date, 1, 1, array[1]::int[]) as status`,
      [TOKEN_RENEW],
    );
    expect(refused[0].status).toBe("disabled");
  });
});

describe("Req-168.a extras (note, public list, center name)", () => {
  it("returns the center and the full learner name without changing given_name", async () => {
    await db.query(`update level_settings set home_revisions_enabled = true where establishment_id = $1`, [EST]);
    const lookup = await asAnon<{
      status: string;
      given_name: string;
      learner_name: string;
      learner_name_ar: string;
      center_name: string;
      center_name_ar: string;
    }>(
      `select status, given_name, learner_name, learner_name_ar, center_name, center_name_ar from public.home_revision_lookup($1)`,
      [TOKEN_RENEW],
    );
    expect(lookup[0]).toMatchObject({
      status: "ok",
      given_name: "Youssef",
      learner_name: "Youssef Benali",
      learner_name_ar: "يوسف بنعلي",
      center_name: "Centre An-Nour",
      center_name_ar: "مركز النور للتحفيظ",
    });
  });

  it("stores an optional remark and lists recent home revisions for the token only", async () => {
    const declared = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-10-21'::date, 8, 8, array[8]::int[], $2) as status`,
      [TOKEN_RENEW, "avec le père"],
    );
    expect(declared[0].status).toBe("ok");
    const saved = await db.query<{ comment: string; home_status: string }>(
      `select comment, home_status from quran_evaluations
       where learner_id = $1 and declared_at_home and evaluated_on = '2026-10-21'`,
      [YOUSSEF],
    );
    expect(saved.rows[0]).toEqual({ comment: "avec le père", home_status: "pending" });
    const batch = await db.query<{ note: string }>(
      `select note from home_revision_batches where learner_id = $1 and declared_on = '2026-10-21'`,
      [YOUSSEF],
    );
    expect(batch.rows[0].note).toBe("avec le père");
    const listed = await asAnon<{ hizb: number; note: string; home_status: string }>(
      `select hizb, note, home_status from public.list_home_revisions_for_token($1)`,
      [TOKEN_RENEW],
    );
    expect(listed.some((row) => Number(row.hizb) === 8 && row.note === "avec le père" && row.home_status === "pending")).toBe(true);
    const hidden = await asAnon(
      `select hizb from public.list_home_revisions_for_token($1)`,
      [TOKEN_BAD],
    );
    expect(hidden).toEqual([]);
    const tooLong = await asAnon<{ status: string }>(
      `select public.declare_home_revision($1, '2026-10-22'::date, 9, 9, array[9]::int[], $2) as status`,
      [TOKEN_RENEW, "x".repeat(281)],
    );
    expect(tooLong[0].status).toBe("note");
  });
});
