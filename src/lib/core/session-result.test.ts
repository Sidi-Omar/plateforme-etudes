import { describe, expect, it } from "vitest";
import { learnerAnswered, missingCount, resultTone, type SessionResult } from "./session-result";

const result = (over: Partial<SessionResult>): SessionResult => ({
  members: 4,
  present: 0,
  absent: 0,
  newLearners: 0,
  revisionLearners: 0,
  noRecitation: 0,
  complete: 0,
  ...over,
});

describe("session result", () => {
  it("a learner is answered when absent, when they recited, or when marked « n'a pas récité »", () => {
    expect(learnerAnswered({ attendance: "absent", recitations: 0, noRecitation: false })).toBe(true);
    expect(learnerAnswered({ attendance: "present", recitations: 2, noRecitation: false })).toBe(true);
    expect(learnerAnswered({ attendance: null, recitations: 1, noRecitation: false })).toBe(true);
    expect(learnerAnswered({ attendance: "present", recitations: 0, noRecitation: true })).toBe(true);
    // Present without any recitation nor the flag: still to complete.
    expect(learnerAnswered({ attendance: "present", recitations: 0, noRecitation: false })).toBe(false);
    expect(learnerAnswered({ attendance: null, recitations: 0, noRecitation: false })).toBe(false);
  });

  it("colours the session: complete, partial, nothing", () => {
    expect(resultTone(result({ complete: 4 }))).toBe("complete");
    expect(resultTone(result({ complete: 1 }))).toBe("partial");
    expect(resultTone(result({ complete: 0 }))).toBe("none");
    expect(resultTone(result({ members: 0, complete: 0 }))).toBe("none");
    expect(missingCount(result({ complete: 1 }))).toBe(3);
  });
});
