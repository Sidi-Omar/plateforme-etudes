"use client";

import Link from "next/link";
import { includeLearnerOnDate } from "@/server/actions/groups";
import { saveSessionSheet } from "@/server/actions/sessions";
import { useI18n } from "@/lib/i18n/provider";
import type { AttendanceStatus } from "@/lib/types";
import type { Pace } from "@/modules/quran/evaluation";
import { displayName } from "@/lib/names";
import { sessionPresence } from "@/modules/quran/synthesis";

export type SheetLearner = {
  id: string;
  fullName: string;
  fullNameAr: string;
  attendance: AttendanceStatus | null;
  pace: Pace;
  levelHizbs: number;
  todayCount: number;
  pendingJoin: string | null;
  noRecitation?: boolean;
};

/** 1.2.3: an explicit mark wins, so a presence already entered can be corrected both ways. */
const presence = (learner: SheetLearner) => sessionPresence(learner);

export function SessionBoard({
  groupId,
  date,
  learners,
}: {
  groupId: string;
  date: string;
  learners: SheetLearner[];
}) {
  const { t, locale } = useI18n();
  return (
    <ul data-testid="session-roster" className="grid gap-2">
      {learners.map((learner) => {
        const name = displayName(learner, locale);
        const state = presence(learner);
        return (
          <li key={learner.id} className="flex flex-col gap-2 card-edu px-3 py-2 sm:flex-row sm:items-center">
            {learner.pendingJoin ? (
              <div className="min-w-0 flex-1">
                <span className="block font-medium text-foreground">{name}</span>
                <span className="block text-xs text-muted-foreground">{t("session.notYet", { date: learner.pendingJoin })}</span>
              </div>
            ) : (
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {/* 1.6.14: the name opens the learner file, as everywhere; recording keeps its own button. */}
              <Link href={`/learners/${learner.id}`} data-testid="roster-learner" className="min-w-0 flex-1 no-underline">
                <span className="block font-medium text-primary">{name}</span>
                <span className="block text-xs text-muted-foreground">
                  {t("session.hizbCount", { n: learner.levelHizbs })}
                  {learner.todayCount > 0 ? ` · ${t("advance.passageCount", { n: learner.todayCount })}` : ""}
                </span>
              </Link>
              <form action={saveSessionSheet}>
                <input type="hidden" name="intent" value="recite" />
                <input type="hidden" name="group_id" value={groupId} />
                <input type="hidden" name="date" value={date} />
                <input type="hidden" name="learner_id" value={learner.id} />
                <button type="submit" data-testid="roster-recite" className="min-h-9 shrink-0 rounded-lg bg-primary/10 px-3 text-xs font-medium text-primary">
                  {t("advance.recite")}
                </button>
              </form>
            </div>
            )}
            {learner.pendingJoin ? (
              <form action={includeLearnerOnDate}>
                <input type="hidden" name="group_id" value={groupId} />
                <input type="hidden" name="date" value={date} />
                <input type="hidden" name="learner_id" value={learner.id} />
                <button type="submit" className="min-h-9 rounded-full bg-primary px-3 text-xs text-primary-foreground">
                  {t("session.include")}
                </button>
              </form>
            ) : null}
            {learner.pendingJoin ? null : state === "present" ? (
              <span className="flex items-center gap-2" data-testid="presence-present">
                <span className="rounded-full bg-success px-3 py-1 text-xs text-success-foreground">{t("attendance.present")}</span>
                {learner.noRecitation && learner.todayCount === 0 ? (
                  <span className="rounded-full bg-muted px-2 py-1 text-xs text-muted-foreground" data-testid="no-recitation">
                    {t("wizard.noRecitation")}
                  </span>
                ) : null}
                <MarkButton groupId={groupId} date={date} learnerId={learner.id} status="absent" label={t("attendance.absent")} />
              </span>
            ) : null}
            {!learner.pendingJoin && state === "absent" ? (
              <span className="flex items-center gap-2" data-testid="presence-absent">
                <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{t("attendance.absent")}</span>
                <MarkButton groupId={groupId} date={date} learnerId={learner.id} status="present" label={t("attendance.present")} />
              </span>
            ) : null}
            {!learner.pendingJoin && state === "pending" ? (
              <span className="flex items-center gap-1">
                <span className="rounded-full bg-border px-2 py-1 text-xs text-muted-foreground">{t("session.pending")}</span>
                <MarkButton groupId={groupId} date={date} learnerId={learner.id} status="present" label={t("attendance.present")} />
                <MarkButton groupId={groupId} date={date} learnerId={learner.id} status="absent" label={t("attendance.absent")} />
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function MarkButton({
  groupId,
  date,
  learnerId,
  status,
  label,
}: {
  groupId: string;
  date: string;
  learnerId: string;
  status: "present" | "absent";
  label: string;
}) {
  return (
    <form action={saveSessionSheet}>
      <input type="hidden" name="intent" value="attendance" />
      <input type="hidden" name="group_id" value={groupId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="learner_ids" value={learnerId} />
      <input type="hidden" name={`status_${learnerId}`} value={status} />
      <button type="submit" className="min-h-9 rounded-full border border-border px-3 text-xs text-primary">
        {label}
      </button>
    </form>
  );
}
