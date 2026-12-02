"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { setLearnerStatus } from "@/server/actions/learners";
import { useI18n } from "@/lib/i18n/provider";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";

const STATUSES = ["active", "paused", "withdrawn"] as const;

export function LearnerList({
  learners,
  manage,
  today,
}: {
  manage: boolean;
  today: string;
  learners: {
    id: string;
    title: string;
    subtitle: string;
    status: string;
    statusLabel: string;
    kindLabel: string;
    groups: string;
    enrollmentDate: string;
    leftOn: string | null;
    levelTitle: string;
    levelDetail: string;
  }[];
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("active");
  const visible = useMemo(
    () =>
      learners.filter((learner) => {
        const haystack = `${learner.title} ${learner.subtitle}`.toLowerCase();
        if (query && !haystack.includes(query.trim().toLowerCase())) return false;
        if (status !== "all" && learner.status !== status) return false;
        return true;
      }),
    [learners, query, status],
  );
  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("common.search")} />
        <div className="flex gap-2">
          {["all", "active", "paused", "withdrawn"].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatus(value)}
              className={`rounded-full border px-3 py-1 text-sm ${status === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`}
            >
              {value === "all" ? t("common.all") : t(`learner.${value}`)}
            </button>
          ))}
        </div>
      </div>
      {learners.length === 0 ? <p className="text-sm text-muted-foreground">{t("learner.empty")}</p> : null}
      {learners.length > 0 && visible.length === 0 ? <p className="text-sm text-muted-foreground">{t("empty.search")}</p> : null}
      <div className="grid gap-3">
        {visible.map((learner) => (
          <article key={learner.id} className="card-edu px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Link href={`/learners/${learner.id}`} className="font-medium">
                  {learner.title}
                </Link>
                <p className="text-sm text-muted-foreground" dir="ltr">
                  {learner.subtitle}
                </p>
              </div>
              <Badge variant={learner.status === "active" ? "default" : "muted"}>{learner.statusLabel}</Badge>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {learner.kindLabel}
              {learner.groups ? ` · ${learner.groups}` : ""}
            </p>
            <p className="mt-1 text-sm">
              <span className="font-medium">{learner.levelTitle}</span>
              <span className="text-muted-foreground"> · {learner.levelDetail}</span>
            </p>
            {manage ? <StatusForm learner={learner} today={today} /> : null}
          </article>
        ))}
      </div>
    </div>
  );
}

function StatusForm({
  learner,
  today,
}: {
  learner: { id: string; status: string; enrollmentDate: string; leftOn: string | null };
  today: string;
}) {
  const { t } = useI18n();
  const [withdraw, setWithdraw] = useState(learner.status === "withdrawn");
  return (
    <div className="mt-3 grid gap-2">
      <div className="flex flex-wrap gap-2">
        {STATUSES.map((value) =>
          value === "withdrawn" ? (
            <button
              key={value}
              type="button"
              onClick={() => setWithdraw(true)}
              className={`min-h-11 rounded-md border px-3 py-2 text-sm ${learner.status === value || withdraw ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
            >
              {t("learner.withdrawn")}
            </button>
          ) : (
            <form key={value} action={setLearnerStatus} className="inline">
              <input type="hidden" name="id" value={learner.id} />
              <input type="hidden" name="status" value={value} />
              <button
                type="submit"
                className={`min-h-11 rounded-md border px-3 py-2 text-sm ${learner.status === value && !withdraw ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
              >
                {t(`learner.${value}`)}
              </button>
            </form>
          ),
        )}
      </div>
      {withdraw ? (
        <form action={setLearnerStatus} className="grid gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-end">
          <input type="hidden" name="id" value={learner.id} />
          <input type="hidden" name="status" value="withdrawn" />
          <label className="grid gap-1 text-sm">
            <span>{t("learner.leftOn")}</span>
            <Input name="left_on" type="date" dir="ltr" required min={learner.enrollmentDate} defaultValue={learner.leftOn ?? today} />
          </label>
          <label className="grid gap-1 text-sm">
            <span>{t("learner.withdrawReason")}</span>
            <Input name="reason" required minLength={2} />
          </label>
          <button type="submit" className="min-h-11 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">
            {t("learner.applyStatus")}
          </button>
        </form>
      ) : null}
    </div>
  );
}
