import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ORDER = [
  "20261020120000_init.sql",
  "20261020190000_platform_settings.sql",
  "20261020210000_advisor_fixes.sql",
  "20261020230000_integrity.sql",
  "20261020233000_staff_scope.sql",
  "20261020234500_directory_readonly.sql",
  "20261020240000_profile_guard.sql",
  "20261020241000_minor_consent.sql",
  "20261020242000_learner_visibility.sql",
  "20261021010000_riwayat.sql",
  "20261022010000_evaluations.sql",
  "20261022020000_revision_hizbs.sql",
  "20261024010000_levels.sql",
  "20261025010000_followup.sql",
  "20261026010000_portals.sql",
  "20261027010000_home_revisions.sql",
  "20261028010000_lifecycle.sql",
  "20261029010000_views.sql",
  "20261030010000_center_logos.sql",
  "20261031010000_go_live.sql",
  "20261104010000_circle_preference.sql",
  "20261109010000_learner_division.sql",
  "20261110010000_isolated_parts.sql",
  "20261110020000_teacher_directory.sql",
  "20261111010000_center_hard_delete.sql",
  "20261111020000_owner_sql_bypass.sql",
  "20261111030000_owner_password_book.sql",
  "20261111040000_owner_comptes_table.sql",
  "20261111050000_centre_motto.sql",
  "20261113010000_auto_confirm_email.sql",
  "20261113020000_centre_configuration.sql",
  "20261115010000_optional_people.sql",
  "20261115020000_staff_duty.sql",
  "20261115030000_default_fee_tiers.sql",
  "20261118010000_recitation_verse.sql",
  "20261118020000_recitation_verse_surah.sql",
  "20261123010000_revision_delay.sql",
  "20261130010000_acquired_hizbs.sql",
  "20261201010000_home_revisions.sql",
];

describe("migration order", () => {
  it("applies every hosted migration, in order, from the same directory the demo boots", () => {
    const files = readdirSync(resolve("supabase/migrations"))
      .filter((name) => name.endsWith(".sql"))
      .sort();
    expect(files).toEqual(ORDER);
    const boot = readFileSync(resolve("src/lib/db/client.ts"), "utf8");
    expect(boot).toContain("supabase/migrations");
    expect(boot).toContain(".sort()");
  });

  it("reads staff phones from profiles_directory, not from profiles", () => {
    // 1.4.2: the read layer is split by domain under src/server/queries/.
    const queries = readdirSync(resolve("src/server/queries")).map((name) => readFileSync(resolve("src/server/queries", name), "utf8")).join("\n");
    expect(queries).toContain("from profiles_directory where id = $1");
    expect(queries).toContain("from profiles_directory where role = 'teacher'");
    expect(queries).not.toMatch(/from\s+profiles\s/i);
    expect(queries).not.toMatch(/select\s+\*\s+from\s+profiles/i);
  });
});
