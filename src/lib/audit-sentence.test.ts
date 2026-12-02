import { describe, expect, it } from "vitest";
import { makeT } from "@/lib/i18n/translate";
import fr from "../../messages/fr.json";
import ar from "../../messages/ar.json";
import { auditReferences, describeAudit, type AuditLookups, type AuditRow } from "./audit-sentence";

const t = makeT(fr as never);
const tAr = makeT(ar as never);
const L = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";
const G = "33333333-3333-4333-8333-333333333333";
const lookups: AuditLookups = {
  learners: new Map([[L, { fullName: "Ahmed B.", fullNameAr: "أحمد" }]]),
  people: new Map(),
  sessions: new Map([[S, { date: "2026-11-24", groupId: G }]]),
  groups: new Map([[G, { name: "Al-Fajr", nameAr: "الفجر" }]]),
  grades: new Map(),
};
const row = (over: Partial<AuditRow>): AuditRow => ({
  id: "1",
  action: "update",
  entity: "attendance",
  createdAt: "2026-11-24T20:41:00Z",
  actorId: null,
  actorName: "Yasser",
  actorNameAr: "الأستاذ ياسر",
  summary: {},
  ...over,
});

describe("journal en phrases (1.2.4a)", () => {
  it("décrit un changement de présence sans nom de table ni identifiant", () => {
    const line = describeAudit(
      row({ summary: { before: { id: "x", learner_id: L, session_id: S, status: "absent" }, after: { id: "x", learner_id: L, session_id: S, status: "present" } } }),
      lookups,
      t,
      "fr",
    )!;
    expect(line.who).toBe("Yasser");
    expect(line.text).toBe("a changé la présence de Ahmed B..");
    expect(line.context).toContain("Al-Fajr");
    expect(line.changes).toEqual([{ field: "Statut", before: "Absent", after: "Présent" }]);
    const all = JSON.stringify(line);
    expect(all).not.toContain("attendance");
    expect(all).not.toContain(L);
  });
  it("cache un enregistrement sans changement (présent → présent)", () => {
    const same = { learner_id: L, session_id: S, status: "present" };
    expect(describeAudit(row({ summary: { before: same, after: { ...same } } }), lookups, t, "fr")).toBeNull();
  });
  it("écrit la phrase en arabe", () => {
    const line = describeAudit(row({ action: "create", summary: { learner_id: L, session_id: S, status: "absent" } }), lookups, tAr, "ar")!;
    expect(line.who).toBe("الأستاذ ياسر");
    expect(line.text).toContain("أحمد");
    expect(line.context).toContain("الفجر");
  });
  it("nomme la sourate dans le journal d’une plage de versets (Req-13.1)", () => {
    const line = describeAudit(
      row({
        action: "create",
        entity: "evaluation",
        summary: {
          learner_id: L,
          session_id: S,
          kind: "revision",
          portion_mode: "verse",
          unit_start: 59,
          ayah_start: 1,
          ayah_end: 30,
          surah_start: 78,
          surah_end: 78,
        },
      }),
      lookups,
      tAr,
      "ar",
    )!;
    expect(line.detail).toBe("مراجعة : الحزب 59 (عم يتساءلون عن)، (سورة النبأ) من الآية 1 إلى الآية 30");
  });

  it("liste les identifiants à résoudre", () => {
    const refs = auditReferences([row({ summary: { before: { learner_id: L, session_id: S }, after: { learner_id: L, session_id: S } } })]);
    expect(refs.learners).toEqual([L]);
    expect(refs.sessions).toEqual([S]);
  });

  it("distingue une révision maison d’une récitation de séance (Req-168.a)", () => {
    const line = describeAudit(
      row({
        action: "create",
        entity: "evaluation",
        actorName: null,
        actorNameAr: null,
        summary: {
          learner_id: L,
          kind: "revision",
          declared_at_home: true,
          home_status: "pending",
          portion_mode: "athman",
          unit_denominator: 8,
          unit_start: 1,
          unit_end: 8,
          comment: "avec le père",
        },
      }),
      lookups,
      t,
      "fr",
    )!;
    expect(line.badge).toBe("Révision maison");
    expect(line.detail).toMatch(/^Révision maison/);
    expect(line.detail).not.toMatch(/^Révision :/);
    const arabic = describeAudit(
      row({
        action: "create",
        entity: "evaluation",
        summary: {
          learner_id: L,
          kind: "revision",
          declared_at_home: true,
          home_status: "pending",
          portion_mode: "athman",
          unit_denominator: 8,
          unit_start: 1,
          unit_end: 8,
        },
      }),
      lookups,
      tAr,
      "ar",
    )!;
    expect(arabic.badge).toBe("مراجعة منزلية");
    expect(arabic.detail).toContain("الحزب 1 (الحمد لله رب)");
    expect(arabic.detail).not.toMatch(/ثمن/);
    expect(arabic.detail).not.toMatch(/ثمن 1 و 2/);
  });
});
