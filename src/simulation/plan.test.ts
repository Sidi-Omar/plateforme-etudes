import { describe, expect, it } from "vitest";
import { fromSixteenths, toSixteenths as appSixteenths } from "@/modules/quran/evaluation";
import { currentAbsenceStreak, hizbMemories, staleHizbs } from "@/modules/quran/follow";
import {
  MAX_EIGHTH,
  MAX_SIXTEENTH,
  SIMULATION_FROM,
  SIMULATION_UNTIL,
  buildSimulationPlan,
  formatSummary,
  summarize,
  toSixteenths,
  weekdayOf,
} from "./plan.ts";

describe("simulation plan", () => {
  const plan = buildSimulationPlan();

  it("is reproducible and stays inside the requested shape", () => {
    expect(JSON.stringify(buildSimulationPlan())).toBe(JSON.stringify(plan));
    expect(plan.teachers).toHaveLength(5);
    expect(plan.groups).toHaveLength(8);
    expect(plan.learners).toHaveLength(60);
    expect(plan.learners.filter((learner) => learner.kind === "child")).toHaveLength(35);
    expect(plan.learners.filter((learner) => learner.kind === "adult")).toHaveLength(25);
    const taught = new Map<string, number>();
    for (const group of plan.groups) taught.set(group.teacherId, (taught.get(group.teacherId) ?? 0) + 1);
    expect([...taught.values()].filter((count) => count === 2)).toHaveLength(3);
    expect(new Set(plan.learners.map((learner) => learner.fullNameAr)).size).toBe(60);
    const active = new Map<string, number>();
    for (const membership of plan.memberships) {
      if (membership.leftOn === null) active.set(membership.learnerId, (active.get(membership.learnerId) ?? 0) + 1);
    }
    expect([...active.values()].every((count) => count === 1)).toBe(true);
    expect(plan.memberships.filter((membership) => membership.leftOn !== null)).toHaveLength(3);
    const counts = summarize(plan).byProfile;
    expect(counts.strong.learners / 60).toBeGreaterThan(0.35);
    expect(counts.strong.learners / 60).toBeLessThan(0.45);
    expect(counts.medium.learners / 60).toBeGreaterThan(0.3);
    expect(counts.weak.learners / 60).toBeGreaterThan(0.2);
    expect(plan.learners.some((learner) => learner.startHizbs === 2)).toBe(true);
    expect(plan.learners.some((learner) => learner.startHizbs === 6)).toBe(true);
    expect(plan.learners.some((learner) => learner.startHizbs === 12)).toBe(true);
    expect(plan.exams.some((exam) => exam.gradeValue >= 4)).toBe(true);
    expect(plan.exams.some((exam) => exam.gradeValue < 4)).toBe(true);
    const summary = summarize(plan);
    expect(summary.examsPassed).toBeGreaterThan(0);
    expect(summary.examsFailed).toBeGreaterThan(0);
    expect(summary.eligible).toBeGreaterThan(0);
    expect(formatSummary(summary)).not.toMatch(/Demo-Access|password/i);
    const streaks = new Map<string, { on: string; status: string }[]>();
    for (const mark of plan.attendance) {
      const list = streaks.get(mark.learnerId) ?? [];
      list.push({ on: plan.sessions.find((session) => session.id === mark.sessionId)?.date ?? "", status: mark.status });
      streaks.set(mark.learnerId, list);
    }
    expect([...streaks.values()].some((marks) => currentAbsenceStreak(marks) >= 3)).toBe(true);
    const staleLearner = plan.learners.some((learner) => {
      const memories = hizbMemories(
        plan.evaluations
          .filter((item) => item.learnerId === learner.id)
          .map((item) => ({
            on: item.date,
            kind: item.kind,
            validates: item.gradeValue > 1,
            portion: { mode: "athman" as const, denominator: item.denominator, start: item.start, end: item.end },
          })),
      );
      return staleHizbs(memories, "2026-10-24", 30).length > 0;
    });
    expect(staleLearner).toBe(true);
  });

  it("meets on Friday only for the week-end halaqa and keeps portions coherent", () => {
    const friday = plan.groups.find((group) => group.key === "friday");
    expect(friday?.weekdays).toContain(5);
    for (const session of plan.sessions) {
      if (weekdayOf(session.date) !== 5) continue;
      expect(session.groupId).toBe(friday?.id);
      expect(session.date >= SIMULATION_FROM && session.date <= SIMULATION_UNTIL).toBe(true);
    }
    const byLearner = new Map<string, typeof plan.evaluations>();
    for (const evaluation of plan.evaluations) {
      const list = byLearner.get(evaluation.learnerId) ?? [];
      list.push(evaluation);
      byLearner.set(evaluation.learnerId, list);
    }
    for (const learner of plan.learners) {
      const news = (byLearner.get(learner.id) ?? [])
        .filter((evaluation) => evaluation.kind === "new")
        .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
      let previous: (typeof news)[number] | null = null;
      for (const evaluation of news) {
        expect(evaluation.denominator === 8 ? evaluation.end : evaluation.end).toBeLessThanOrEqual(
          evaluation.denominator === 8 ? MAX_EIGHTH : MAX_SIXTEENTH,
        );
        const span = toSixteenths(evaluation);
        expect(span.end).toBeLessThanOrEqual(MAX_SIXTEENTH);
        expect(appSixteenths({ mode: "athman", ...evaluation, denominator: evaluation.denominator })).toEqual(span);
        if (previous) {
          const before = toSixteenths(previous);
          if (previous.gradeValue === 1) expect(span.start).toBe(before.start);
          else expect(span.start).toBe(before.end + 1);
        }
        previous = evaluation;
      }
      for (const evaluation of byLearner.get(learner.id) ?? []) {
        if (evaluation.kind !== "revision") continue;
        const hizb = evaluation.end / 8;
        const validatedBefore = news.filter((item) => item.date < evaluation.date && item.gradeValue > 1);
        const reached = validatedBefore.reduce((end, item) => Math.max(end, toSixteenths(item).end), 0);
        expect(hizb).toBeLessThanOrEqual(Math.floor(reached / 16));
      }
    }
  });

  it("matches the application portion grid", () => {
    expect(fromSixteenths(1, 2, 8)).toEqual({ mode: "athman", denominator: 8, start: 1, end: 1 });
    expect(toSixteenths({ denominator: 8, start: 480, end: 480 }).end).toBe(MAX_SIXTEENTH);
  });
});
