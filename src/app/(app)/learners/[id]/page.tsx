import { createHash } from "node:crypto";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteLearner } from "@/components/delete-learner";
import { HomeLinkPanel } from "@/components/home-link-panel";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { ActionsMenu } from "@/components/actions-menu";
import { ErrorNote, Field, PageHeader, PrimaryLink } from "@/components/ui-bits";
import { formatDate, formatMad } from "@/lib/core/dates";
import { needsGuardian } from "@/lib/core/guardianship";
import { FEATURES } from "@/lib/features";
import { displayName } from "@/lib/names";
import { isDemoMode } from "@/lib/mode";
import { allowedTabs } from "@/lib/views";
import { hizbBoard } from "@/modules/quran/board";
import { applyRevisionAlert, hizbCellBackground, lastActivityByHizb } from "@/modules/quran/prior";
import { revisionDelayDays } from "@/server/center-config";
import { formatHizbPosition } from "@/modules/quran/format";
import { formatHomeRevisionRange, groupHomeRevisions } from "@/modules/quran/home-revision";
import { LearnerStatsPanel } from "@/components/learner-stats-panel";
import { lastSevenDates, periodRange } from "@/lib/core/stats";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { cancelEvaluation } from "@/server/actions/sessions";
import { openPortalAccess, resetAccountPassword, setPortalActive } from "@/server/actions/staff";
import {
  canManage,
  canWriteDirectory,
  getLearner,
  homeLinkMatches,
  learnerAttendance,
  learnerCovering,
  learnerDeletable,
  learnerExams,
  learnerHomeDays,
  learnerHomeLink,
  learnerHomeToken,
  learnerPortalAccess,
  learnerRecitations,
  listGrades,
  listHomeRevisions,
  loadMushaf,
  paymentsForSubject,
  requireProfile,
} from "@/server/queries";
import { learnerPresenceFacts } from "@/server/stats-queries";
import { HomeBadge, HomeMapLegend } from "@/components/home-badge";
import { StudentStep } from "@/components/student-step";
import { parseLearnerPageParams } from "@/lib/learner-page";
import { loadView } from "@/server/views";
import { learnerNeighbors } from "@/server/queries";

export default async function LearnerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ exam?: string; access?: string; error?: string; token?: string; link?: string; tab?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const ctx = await requireProfile();
  const learner = await getLearner(id);
  if (!learner) notFound();
  const manage = canManage(ctx.profile.role);
  const write = canWriteDirectory(ctx.profile.role);
  // 1.6.12: one complete learner file, the same from every link: all parts on one page (no tabs), in this order,
  // with shortcuts in the header. Old ?tab= links still open this same page.
  const allowed = new Set(allowedTabs("learner", ctx.profile.role).map((item) => item.id));
  const sections = ["progress", "stats", "profil", "exams", "payments"].filter((id) => allowed.has(id));
  const has = (id: string) => sections.includes(id);
  const groupLabel = learner.groups.length
    ? learner.groups.map((group) => displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)).join(" · ")
    : ctx.t("common.none");
  const levelLabel = learner.level.reached
    ? ctx.locale === "ar"
      ? learner.level.reached.labelAr
      : learner.level.reached.labelFr
    : ctx.t("level.none");

  // 1.6.15: every part loads on its own. One failing read no longer breaks the whole file: its part shows a notice,
  // the rest of the file is shown, and the error is logged with the part's name (Vercel logs).
  const failed = new Set<string>();
  async function safe<T>(part: string, label: string, load: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await load();
    } catch (error) {
      failed.add(part);
      console.error(`[learner ${id}] ${label} failed:`, error instanceof Error ? error.message : error);
      return fallback;
    }
  }
  const statsFrom = periodRange(ctx.today.iso, "month").from < lastSevenDates(ctx.today.iso)[0] ? periodRange(ctx.today.iso, "month").from : lastSevenDates(ctx.today.iso)[0];
  const [recitations, covering, mushaf, delayDays, homeNotes, homeDays] = await Promise.all([
    safe("progress", "recitations", () => learnerRecitations(id), [] as Awaited<ReturnType<typeof learnerRecitations>>),
    safe("progress", "covering", () => learnerCovering(id), [] as Awaited<ReturnType<typeof learnerCovering>>),
    learner.establishmentId ? safe("progress", "mushaf", () => loadMushaf(learner.establishmentId!), null) : Promise.resolve(null),
    learner.establishmentId ? safe("progress", "delay", () => revisionDelayDays(learner.establishmentId!), 30) : Promise.resolve(30),
    safe("progress", "home revisions", () => listHomeRevisions(id), [] as Awaited<ReturnType<typeof listHomeRevisions>>),
    safe("progress", "home days", () => learnerHomeDays(id, ctx.today.iso), {} as Record<number, number>),
  ]);
  const [access, deletable, attendance, homeLink, exams, payments, grades, presenceFacts] = await Promise.all([
    has("profil") && manage ? safe("profil", "portal access", () => learnerPortalAccess(id), null) : Promise.resolve(null),
    has("profil") && write ? safe("profil", "deletable", () => learnerDeletable(id), false) : Promise.resolve(false),
    has("profil") ? safe("profil", "attendance", () => learnerAttendance(id), [] as Awaited<ReturnType<typeof learnerAttendance>>) : Promise.resolve([] as Awaited<ReturnType<typeof learnerAttendance>>),
    has("profil") && write ? safe("profil", "home link", () => learnerHomeLink(id), null) : Promise.resolve(null),
    has("exams") && FEATURES.exams ? safe("exams", "exams", () => learnerExams(id), [] as Awaited<ReturnType<typeof learnerExams>>) : Promise.resolve([] as Awaited<ReturnType<typeof learnerExams>>),
    has("payments") && manage ? safe("payments", "payments", () => paymentsForSubject({ learnerId: id }), [] as Awaited<ReturnType<typeof paymentsForSubject>>) : Promise.resolve([] as Awaited<ReturnType<typeof paymentsForSubject>>),
    has("stats") && learner.establishmentId ? safe("stats", "grades", () => listGrades(learner.establishmentId!), [] as Awaited<ReturnType<typeof listGrades>>) : Promise.resolve([] as Awaited<ReturnType<typeof listGrades>>),
    has("stats") ? safe("stats", "presence", () => learnerPresenceFacts(id, statsFrom, ctx.today.iso), [] as Awaited<ReturnType<typeof learnerPresenceFacts>>) : Promise.resolve([] as Awaited<ReturnType<typeof learnerPresenceFacts>>),
  ]);
  // 1.5.6: the active link stays visible (sealed copy); an older link still shows once from ?token= after creation.
  const sealedToken = homeLink?.active ? await safe("profil", "home token", () => learnerHomeToken(id), null) : null;
  const token = sealedToken ?? (has("profil") && write && /^[0-9a-f]{64}$/.test(query.token ?? "") ? query.token! : "");
  const shown =
    Boolean(sealedToken) ||
    (Boolean(token) && (await safe("profil", "home link match", () => homeLinkMatches(id, createHash("sha256").update(token).digest("hex")), false)));
  const headerList = has("profil") && write ? await headers() : null;
  const host = headerList?.get("x-forwarded-host") ?? headerList?.get("host");
  const proto = headerList?.get("x-forwarded-proto") ?? "http";
  const homeUrl = shown && host ? `${proto}://${host}/r/${token}` : null;
  const rawBoard = hizbBoard(covering, learner.paceDenominator, mushaf ?? undefined);
  const board = rawBoard.length
    ? applyRevisionAlert(rawBoard, lastActivityByHizb(recitations), ctx.today.iso, delayDays, recitations, mushaf ?? undefined)
    : [];
  const guarded = needsGuardian(learner.kind, learner.birthDate ?? "", ctx.today.iso);
  const acquired = board.filter((cell) => cell.tone === "acquired" || cell.tone === "due").length;
  const startedCells = board.filter((cell) => cell.tone === "started").length;
  const homeBatches = groupHomeRevisions(
    homeNotes.map((note) => ({
      id: note.id,
      learnerId: note.learnerId,
      on: note.on,
      createdAt: note.createdAt,
      hizb: note.hizb,
      note: note.note,
      status: note.status,
    })),
  );
  // 1.5.2: previous / next learner on every learner file, in the order of the learners list (saved filters and sort).
  const neighbors = await safe(
    "nav",
    "neighbors",
    async () => {
      const listView = await loadView(ctx.profile, "learners");
      return learnerNeighbors(id, parseLearnerPageParams({}, listView, ctx.locale === "ar" ? "ar" : "fr", [...listView.columns, "progress"]));
    },
    { previous: null, next: null, position: 0, total: 0 } as Awaited<ReturnType<typeof learnerNeighbors>>,
  );
  const stepHref = (otherId: string) => `/learners/${otherId}`;


  return (
    <div>
      <nav className="mb-3 flex items-center gap-2" data-testid="learner-nav" aria-label={ctx.t("nav.learners")}>
        <StudentStep
          href={neighbors.previous ? stepHref(neighbors.previous.id) : null}
          label={ctx.t("advance.previous")}
          ariaLabel={
            neighbors.previous
              ? ctx.t("advance.previousLearner", { name: displayName({ fullName: neighbors.previous.name, fullNameAr: neighbors.previous.nameAr }, ctx.locale) })
              : ctx.t("advance.previous")
          }
          side="prev"
          testId="learner-prev"
        />
        {neighbors.position > 0 ? (
          <span className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums" data-testid="learner-position">
            {neighbors.position}/{neighbors.total}
          </span>
        ) : null}
        <StudentStep
          href={neighbors.next ? stepHref(neighbors.next.id) : null}
          label={ctx.t("advance.next")}
          ariaLabel={
            neighbors.next
              ? ctx.t("advance.nextLearner", { name: displayName({ fullName: neighbors.next.name, fullNameAr: neighbors.next.nameAr }, ctx.locale) })
              : ctx.t("advance.next")
          }
          side="next"
          testId="learner-next"
        />
      </nav>
      <PageHeader
        title={displayName(learner, ctx.locale)}
        hint={`${groupLabel} · ${levelLabel} · ${ctx.t("level.hizbs", { n: learner.level.hizbs })}`}
        action={
          <>
            {write ? (
              <Link
                href={`/learners/${learner.id}/edit`}
                className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
                data-testid="learner-edit"
              >
                {ctx.t("common.edit")}
              </Link>
            ) : null}
            {FEATURES.exams ? <PrimaryLink href={`/exams/new?learner=${learner.id}`}>{ctx.t("level.record")}</PrimaryLink> : null}
            <ActionsMenu label={ctx.t("chrome.more")}>
              <Link href={`/reports/learner/${learner.id}`} className="inline-flex min-h-11 items-center rounded-md px-3 text-sm">
                {ctx.t("report.open")}
              </Link>
            </ActionsMenu>
          </>
        }
        below={
          <nav className="flex w-full gap-1.5 overflow-x-auto pb-0.5" aria-label={ctx.t("learner.sections")} data-testid="learner-sections">
            {sections.map((section) => (
              <a key={section} href={`#${section}`} className="inline-flex h-8 shrink-0 items-center rounded-full border border-border bg-card px-3 text-[13px] no-underline">
                {ctx.t(`view.tab.${section}`)}
              </a>
            ))}
          </nav>
        }
      />
      {query.exam ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("level.saved")}</p> : null}
      <ErrorNote code={query.error} t={ctx.t} />
      {query.access ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("portal.accessSaved")}</p> : null}
      {query.link ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("home.revokedDone")}</p> : null}
      {has("progress") ? (
        <section id="progress" className="mt-8 scroll-mt-72 first:mt-0" data-testid="learner-section-progress">
          <h2 className="mb-3 text-lg font-semibold">{ctx.t("view.tab.progress")}</h2>
          {failed.has("progress") ? <p className="mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm">{ctx.t("learner.partFailed")}</p> : null}
        <section data-testid="learner-progress">
          <p className="text-sm">
            {acquired}/60 {ctx.t("advance.acquired")} · {board.filter((cell) => cell.tone === "due").length} {ctx.t("advance.due")} · {startedCells} {ctx.t("advance.started")}
          </p>
          {board.every((cell) => cell.tone === "empty") ? <p className="mt-2 text-sm text-muted-foreground">{ctx.t("learner.noProgress")}</p> : null}
          <div className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-10" data-testid="learner-board">
            {board.map((hizb) => (
              <div
                key={hizb.number}
                data-tone={hizb.tone}
                data-revised={"revised" in hizb && hizb.revised ? hizb.revised : undefined}
                title={"revised" in hizb && hizb.revised ? ctx.t("advance.revising", { n: hizb.revised }) : undefined}
                className="relative flex h-9 items-center justify-center rounded text-xs font-semibold"
                style={{
                  background: hizbCellBackground(hizb),
                  color: hizb.tone === "due" || hizb.tone === "acquired" ? "var(--success-foreground)" : "var(--primary)",
                }}
              >
                {hizb.number}
                <HomeBadge days={homeDays[hizb.number]} />
              </div>
            ))}
          </div>
          <div className="mt-3">
            <HomeMapLegend t={ctx.t} />
          </div>
          <div className="mt-6 grid gap-3" data-testid="learner-records">
            <h2 className="font-semibold">{ctx.t("life.records")}</h2>
            {recitations.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("learner.noProgress")}</p> : null}
            <ul className="grid gap-2 text-sm">
              {recitations.map((record) => {
                const redo = !record.cancelled && !record.validates;
                const label = ctx.locale === "ar" ? record.labelAr : record.labelFr;
                return (
                <li key={record.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 ${record.cancelled ? "line-through opacity-70" : ""} ${redo ? "border-due-border bg-due-soft" : ""}`}>
                  <span>
                    <span className="block text-xs text-muted-foreground">{formatDate(record.on, ctx.locale)}</span>
                    <span className={redo ? "text-due" : ""}>
                      {ctx.locale === "ar" ? (
                        <bdi dir="rtl">{`${formatHizbPosition(record.portion, ctx.locale)}، ${label}`}</bdi>
                      ) : (
                        `${formatHizbPosition(record.portion, ctx.locale)}, ${label}`
                      )}
                      {record.cancelled ? ` · ${ctx.t("life.cancelled", { reason: record.cancelReason ?? "" })}` : ""}
                    </span>
                  </span>
                  {write ? (
                    <ConfirmSubmit
                      action={cancelEvaluation}
                      fields={{ id: record.id, learner_id: learner.id, restore: record.cancelled ? "1" : "0" }}
                      label={record.cancelled ? ctx.t("life.restore") : ctx.t("life.cancelItem")}
                      title={ctx.t("life.confirmTitle")}
                      body={ctx.t("life.confirmBody")}
                      reasonLabel={record.cancelled ? undefined : ctx.t("life.reason")}
                      pending={ctx.t("common.saving")}
                      cancelLabel={ctx.t("common.cancel")}
                    />
                  ) : null}
                </li>
                );
              })}
            </ul>
            {homeNotes.length ? (
              <div className="mt-6 grid gap-3" data-testid="learner-home-records">
                <h2 className="font-semibold">{ctx.t("nav.homeRevisions")}</h2>
                <ul className="grid gap-2 text-sm">
                  {homeBatches.map((batch) => {
                    const label = formatHomeRevisionRange(batch.hizbs, ctx.locale);
                    return (
                      <li key={batch.ids.join("-")} className="rounded-lg border border-border px-3 py-2">
                        <span className="block text-xs text-muted-foreground">{formatDate(batch.on, ctx.locale)}</span>
                        <span>{ctx.locale === "ar" ? <bdi dir="rtl">{label}</bdi> : label}</span>
                        {batch.note ? <span className="mt-0.5 block text-muted-foreground">{batch.note}</span> : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        </section>
        </section>
      ) : null}
      {has("stats") ? (
        <section id="stats" className="mt-8 scroll-mt-72 first:mt-0" data-testid="learner-section-stats">
          <h2 className="mb-3 text-lg font-semibold">{ctx.t("view.tab.stats")}</h2>
          {failed.has("stats") ? <p className="mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm">{ctx.t("learner.partFailed")}</p> : null}
        <LearnerStatsPanel
          board={board}
          recitations={recitations}
          facts={presenceFacts}
          grades={grades.map((grade) => ({ value: grade.value, labelFr: grade.labelFr, labelAr: grade.labelAr }))}
          today={ctx.today.iso}
          delayDays={delayDays}
          locale={ctx.locale}
          t={ctx.t}
        />
        </section>
      ) : null}
      {has("profil") ? (
        <section id="profil" className="mt-8 scroll-mt-72 first:mt-0" data-testid="learner-section-profil">
          <h2 className="mb-3 text-lg font-semibold">{ctx.t("view.tab.profil")}</h2>
          {failed.has("profil") ? <p className="mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm">{ctx.t("learner.partFailed")}</p> : null}
        <div>
          <dl className="grid gap-3 card-edu p-4 text-sm sm:grid-cols-2">
            <Item label={ctx.t("learner.kind")} value={ctx.t(learner.kind === "child" ? "learner.child" : "learner.adult")} />
            <Item label={ctx.t("common.gender")} value={ctx.t(`gender.${learner.gender}`)} />
            <Item label={ctx.t("learner.birthDate")} value={learner.birthDate ? formatDate(learner.birthDate, ctx.locale) : ctx.t("common.none")} />
            <Item label={ctx.t("common.phone")} value={learner.phone ?? ctx.t("common.none")} />
            <Item
              label={ctx.t("learner.acquiredHizbs")}
              value={
                learner.acquiredHizbs != null
                  ? `${learner.acquiredHizbs}/60 · ${ctx.t(learner.acquiredDirection === "asc" ? "learner.acquiredFrom1" : "learner.acquiredFrom60")}`
                  : ctx.t("common.none")
              }
            />
            <Item
              label={ctx.t("learner.pace")}
              value={ctx.t(
                learner.paceDenominator === 4
                  ? "learner.paceQuarter"
                  : learner.paceDenominator === 16
                    ? "learner.paceSixteenth"
                    : "learner.paceEighth",
              )}
            />
            <Item label={ctx.t("learner.enrollment")} value={formatDate(learner.enrollmentDate, ctx.locale)} />
            <Item label={ctx.t("common.status")} value={ctx.t(`learner.${learner.status}`)} />
            {manage && learner.billingMode === "individual" ? (
              <Item
                label={ctx.t("view.col.fee")}
                value={`${learner.feeTierId ? `${(ctx.locale === "ar" ? learner.feeTierAr || learner.feeTierFr : learner.feeTierFr) ?? ""} · ` : ""}${formatMad(learner.monthlyFeeMad, ctx.locale)}`}
              />
            ) : null}
            {FEATURES.guardians ? (
              <>
                <Item
                  label={ctx.t("learner.guardian")}
                  value={
                    learner.guardianId
                      ? displayName({ fullName: learner.guardianName ?? "", fullNameAr: learner.guardianNameAr }, ctx.locale)
                      : ctx.t("learner.selfPays")
                  }
                />
                <Item label={ctx.t("learner.billing")} value={ctx.t(learner.billingMode === "household" ? "learner.household" : "learner.individual")} />
              </>
            ) : null}
            <div className="sm:col-span-2">
              {!FEATURES.guardians ? null : guarded && learner.guardianConsent ? (
                <p>{ctx.t("learner.consentRecorded", { date: formatDate(learner.guardianConsentAt ?? learner.enrollmentDate, ctx.locale) })}</p>
              ) : guarded ? (
                <p>{ctx.t("learner.consentMissing")}</p>
              ) : null}
              {write && deletable ? <div className="mt-3"><DeleteLearner id={learner.id} /></div> : null}
            </div>
          </dl>
          {access && (FEATURES.guardians || access.kind === "adult") ? (
            <section className="mt-6 card-edu p-4">
              <h2 className="font-semibold">{ctx.t("portal.accessTitle")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{ctx.t(access.kind === "adult" ? "portal.accessAdult" : "portal.accessParent")}</p>
              {access.opened ? (
                <div className="mt-3 grid gap-3">
                  <p className="text-sm">
                    {ctx.t("portal.accessOpen", { email: access.email ?? ctx.t("common.none") })}
                    {" · "}
                    {access.active ? ctx.t("teacher.active") : ctx.t("teacher.inactive")}
                  </p>
                  {access.profileId ? (
                    <>
                      <ConfirmSubmit
                        action={setPortalActive}
                        fields={{ learner_id: learner.id, profile_id: access.profileId, active: access.active ? "false" : "true" }}
                        label={access.active ? ctx.t("teacher.deactivate") : ctx.t("teacher.activate")}
                        title={ctx.t("life.confirmTitle")}
                        body={ctx.t("life.confirmBody")}
                        reasonLabel={access.active ? ctx.t("life.reason") : undefined}
                        pending={ctx.t("common.saving")}
                        cancelLabel={ctx.t("common.cancel")}
                      />
                      <form action={resetAccountPassword} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                        <input type="hidden" name="id" value={access.profileId} />
                        <input type="hidden" name="next" value={`/learners/${learner.id}`} />
                        {isDemoMode() ? (
                          <Field label={ctx.t("life.resetPassword")}>
                            <Input name="password" type="text" dir="ltr" minLength={8} required />
                          </Field>
                        ) : (
                          <p className="text-sm text-muted-foreground">{ctx.t("life.resetByEmail")}</p>
                        )}
                        <SubmitButton label={ctx.t("life.resetPassword")} pendingLabel={ctx.t("common.saving")} />
                      </form>
                    </>
                  ) : null}
                </div>
              ) : (
                <form action={openPortalAccess} className="mt-3 grid gap-3">
                  <p className="text-sm text-muted-foreground">{ctx.t(isDemoMode() ? "portal.accessHint" : "portal.inviteHint")}</p>
                  <input type="hidden" name="learner_id" value={learner.id} />
                  <Field label={ctx.t("common.email")}>
                    <Input name="email" type="email" dir="ltr" autoComplete="off" required />
                  </Field>
                  {isDemoMode() ? (
                    <Field label={ctx.t("portal.password")}>
                      <Input name="password" type="password" dir="ltr" autoComplete="new-password" minLength={8} required />
                    </Field>
                  ) : null}
                  <SubmitButton label={ctx.t("portal.open")} pendingLabel={ctx.t("common.saving")} />
                </form>
              )}
            </section>
          ) : null}
          <section className="mt-6">
            <h2 className="font-semibold">{ctx.t("view.tab.absences")}</h2>
            {attendance.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">{ctx.t("common.none")}</p> : (
              <ul className="mt-2 grid gap-2 text-sm">
                {attendance.slice(0, 8).map((mark) => (
                  <li key={`${mark.date}-${mark.status}`}>
                    {formatDate(mark.date, ctx.locale)} · {displayName({ name: mark.groupName, nameAr: mark.groupNameAr }, ctx.locale)} · {ctx.t(`attendance.${mark.status}`)}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="mt-6">
            <h2 className="font-semibold">{ctx.t("view.tab.home")}</h2>
            {homeLink ? <HomeLinkPanel learnerId={learner.id} enabled={homeLink.enabled} active={homeLink.active} url={homeUrl} t={ctx.t} /> : null}
          </section>
        </div>
        </section>
      ) : null}
      {has("exams") && FEATURES.exams ? (
        <section id="exams" className="mt-8 scroll-mt-72 first:mt-0" data-testid="learner-section-exams">
          <h2 className="mb-3 text-lg font-semibold">{ctx.t("view.tab.exams")}</h2>
          {failed.has("exams") ? <p className="mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm">{ctx.t("learner.partFailed")}</p> : null}
        {exams.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("level.noHistory")}</p> : (
          <ul className="grid gap-2 text-sm">
            {exams.map((exam) => (
              <li key={exam.id} className={`rounded-lg border border-border px-3 py-2 ${exam.cancelled ? "line-through opacity-70" : ""}`}>
                <span className="text-muted-foreground">{formatDate(exam.on, ctx.locale)}</span>
                {" · "}
                {ctx.locale === "ar" ? exam.tierAr : exam.tierFr}
                {" · "}
                {ctx.locale === "ar" ? exam.labelAr : exam.labelFr}
                {" · "}
                {exam.cancelled ? ctx.t("life.cancelled", { reason: exam.cancelReason ?? "" }) : exam.passed ? ctx.t("level.passed") : ctx.t("level.failed")}
                {exam.comment ? <span className="block text-muted-foreground">{exam.comment}</span> : null}
                <Link href={`/exams/${exam.id}`} className="mt-1 block text-primary no-underline">{ctx.t("common.edit")}</Link>
              </li>
            ))}
          </ul>
        )}
        </section>
      ) : null}
      {has("payments") ? (
        <section id="payments" className="mt-8 scroll-mt-72 first:mt-0" data-testid="learner-section-payments">
          <h2 className="mb-3 text-lg font-semibold">{ctx.t("view.tab.payments")}</h2>
          {failed.has("payments") ? <p className="mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm">{ctx.t("learner.partFailed")}</p> : null}
        {payments.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("payment.emptyHistory")}</p> : (
          <ul className="grid gap-2 text-sm">
            {payments.map((payment) => (
              <li key={payment.id} className={payment.cancelled ? "line-through opacity-70" : ""}>
                <Link href={`/payments/${payment.id}`} className="text-primary no-underline">{payment.receiptNumber}</Link>
                {" · "}
                {payment.paidOn} · {formatMad(payment.amountMad, ctx.locale)} · {payment.payerName}
              </li>
            ))}
          </ul>
        )}
        </section>
      ) : null}
    </div>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
