import { createHash } from "node:crypto";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteLearner } from "@/components/delete-learner";
import { HomeLinkPanel } from "@/components/home-link-panel";
import { RecordTabs } from "@/components/record-tabs";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { ActionsMenu } from "@/components/actions-menu";
import { ErrorNote, Field, PageHeader, PrimaryLink } from "@/components/ui-bits";
import { formatDate, formatMad } from "@/lib/core/dates";
import { needsGuardian } from "@/lib/core/guardianship";
import { FEATURES } from "@/lib/features";
import { displayName } from "@/lib/names";
import { isDemoMode } from "@/lib/mode";
import { allowedTabs, resolveTab } from "@/lib/views";
import { hizbBoard } from "@/modules/quran/board";
import { formatRecitation } from "@/modules/quran/format";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { cancelEvaluation, openPortalAccess, resetAccountPassword, setPortalActive } from "@/server/actions";
import {
  canManage,
  canWriteDirectory,
  getLearner,
  homeLinkMatches,
  learnerAttendance,
  learnerCovering,
  learnerDeletable,
  learnerExams,
  learnerHomeLink,
  learnerPortalAccess,
  learnerRecitations,
  listHomeRevisions,
  loadMushaf,
  paymentsForSubject,
  requireProfile,
} from "@/server/queries";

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
  const asked = query.tab === "records" ? "progress" : query.tab === "absences" || query.tab === "home" ? "profil" : query.tab;
  const tab = resolveTab("learner", ctx.profile.role, asked);
  const tabs = allowedTabs("learner", ctx.profile.role).map((item) => ({
    id: item.id,
    label: ctx.t(`view.tab.${item.id}`),
    href: `/learners/${learner.id}?tab=${item.id}`,
  }));
  const groupLabel = learner.groups.length
    ? learner.groups.map((group) => displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)).join(" · ")
    : ctx.t("common.none");
  const levelLabel = learner.level.reached
    ? ctx.locale === "ar"
      ? learner.level.reached.labelAr
      : learner.level.reached.labelFr
    : ctx.t("level.none");

  const access = tab === "profil" && manage ? await learnerPortalAccess(id) : null;
  const deletable = tab === "profil" && write ? await learnerDeletable(id) : false;
  const recitations = tab === "progress" ? await learnerRecitations(id) : [];
  const covering = tab === "profil" || tab === "progress" ? await learnerCovering(id) : [];
  const mushaf = (tab === "profil" || tab === "progress") && learner.establishmentId ? await loadMushaf(learner.establishmentId) : null;
  const attendance = tab === "profil" ? await learnerAttendance(id) : [];
  const exams = tab === "exams" && FEATURES.exams ? await learnerExams(id) : [];
  const homeNotes = tab === "profil" ? await listHomeRevisions(id) : [];
  const homeLink = tab === "profil" && manage ? await learnerHomeLink(id) : null;
  const payments = tab === "payments" && manage ? await paymentsForSubject({ learnerId: id }) : [];
  const token = tab === "profil" && /^[0-9a-f]{64}$/.test(query.token ?? "") ? query.token! : "";
  const shown = Boolean(token) && (await homeLinkMatches(id, createHash("sha256").update(token).digest("hex")));
  const headerList = tab === "profil" && manage ? await headers() : null;
  const host = headerList?.get("x-forwarded-host") ?? headerList?.get("host");
  const proto = headerList?.get("x-forwarded-proto") ?? "http";
  const homeUrl = shown && host ? `${proto}://${host}/r/${token}` : null;
  const board = tab === "profil" || tab === "progress" ? hizbBoard(covering, learner.paceDenominator, mushaf ?? undefined) : [];
  const guarded = needsGuardian(learner.kind, learner.birthDate ?? "", ctx.today.iso);
  const acquired = board.filter((cell) => cell.tone === "acquired").length;
  const startedCells = board.filter((cell) => cell.tone === "started").length;

  return (
    <div>
      <PageHeader
        title={displayName(learner, ctx.locale)}
        hint={`${groupLabel} · ${levelLabel} · ${ctx.t("level.hizbs", { n: learner.level.hizbs })}`}
        action={
          <>
            {FEATURES.exams ? <PrimaryLink href={`/exams/new?learner=${learner.id}`}>{ctx.t("level.record")}</PrimaryLink> : null}
            <ActionsMenu label={ctx.t("chrome.more")}>
              <Link href={`/reports/learner/${learner.id}`} className="inline-flex min-h-11 items-center rounded-md px-3 text-sm">
                {ctx.t("report.open")}
              </Link>
              {write ? (
                <Link href={`/learners/${learner.id}/edit`} className="inline-flex min-h-11 items-center rounded-md px-3 text-sm">
                  {ctx.t("common.edit")}
                </Link>
              ) : null}
            </ActionsMenu>
          </>
        }
      />
      {query.exam ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("level.saved")}</p> : null}
      <ErrorNote code={query.error} t={ctx.t} />
      {query.access ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("portal.accessSaved")}</p> : null}
      {query.link ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("home.revokedDone")}</p> : null}
      <RecordTabs tabs={tabs} current={tab} />
      {tab === "profil" ? (
        <div>
          <dl className="grid gap-3 card-edu p-4 text-sm sm:grid-cols-2">
            <Item label={ctx.t("learner.kind")} value={ctx.t(learner.kind === "child" ? "learner.child" : "learner.adult")} />
            <Item label={ctx.t("common.gender")} value={ctx.t(`gender.${learner.gender}`)} />
            <Item label={ctx.t("learner.birthDate")} value={learner.birthDate ? formatDate(learner.birthDate, ctx.locale) : ctx.t("common.none")} />
            <Item label={ctx.t("common.phone")} value={learner.phone ?? ctx.t("common.none")} />
            <Item label={ctx.t("learner.startingLevel")} value={learner.startingLevel ?? ctx.t("common.none")} />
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
                        <input type="hidden" name="next" value={`/learners/${learner.id}?tab=profil`} />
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
          <section className="mt-6" data-testid="learner-progress-summary">
            <h2 className="font-semibold">{ctx.t("view.tab.progress")}</h2>
            <p className="mt-1 text-sm">
              {acquired}/60 {ctx.t("advance.acquired")} · {startedCells} {ctx.t("advance.started")}
            </p>
          </section>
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
            {homeNotes.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">{ctx.t("home.noNotes")}</p> : null}
            <ul className="mt-2 grid gap-2 text-sm">
              {homeNotes.slice(0, 8).map((note) => (
                <li key={note.id}>
                  {formatDate(note.on, ctx.locale)} · {ctx.t("home.hizb", { n: note.hizb })} · {ctx.t(note.known ? "home.known" : "home.review")} · {ctx.t(`home.status.${note.status}`)}
                </li>
              ))}
            </ul>
            {homeLink ? <HomeLinkPanel learnerId={learner.id} enabled={homeLink.enabled} active={homeLink.active} url={homeUrl} t={ctx.t} /> : null}
          </section>
        </div>
      ) : null}
      {tab === "progress" ? (
        <section data-testid="learner-progress">
          <p className="text-sm">
            {acquired}/60 {ctx.t("advance.acquired")} · {startedCells} {ctx.t("advance.started")}
          </p>
          {board.every((cell) => cell.tone === "empty") ? <p className="mt-2 text-sm text-muted-foreground">{ctx.t("learner.noProgress")}</p> : null}
          <div className="mt-3 grid grid-cols-6 gap-1 sm:grid-cols-10">
            {board.map((hizb) => (
              <div
                key={hizb.number}
                data-tone={hizb.tone}
                className="flex h-8 items-center justify-center rounded text-[10px] font-semibold"
                style={{
                  background: hizb.tone === "acquired" ? "#1F8F7E" : hizb.tone === "started" ? "#F3E6C4" : "#E7EDF3",
                  color: hizb.tone === "acquired" ? "#fff" : "#1F3A5F",
                }}
              >
                {hizb.number}
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-3" data-testid="learner-records">
            <h2 className="font-semibold">{ctx.t("life.records")}</h2>
            {recitations.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("learner.noProgress")}</p> : null}
            <ul className="grid gap-2 text-sm">
              {recitations.map((record) => {
                const redo = !record.cancelled && !record.validates;
                const label = ctx.locale === "ar" ? record.labelAr : record.labelFr;
                return (
                <li key={record.id} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 ${record.cancelled ? "line-through opacity-70" : ""} ${redo ? "border-[#F3D2B3] bg-[#FFF1E6]" : ""}`}>
                  <span>
                    <span className="block text-xs text-muted-foreground">{formatDate(record.on, ctx.locale)}</span>
                    <span className={redo ? "text-[#C2410C]" : ""}>
                      {formatRecitation(record.portion, label, ctx.locale)}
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
          </div>
        </section>
      ) : null}
      {tab === "exams" && FEATURES.exams ? (
        exams.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("level.noHistory")}</p> : (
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
        )
      ) : null}
      {tab === "payments" ? (
        payments.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t("payment.emptyHistory")}</p> : (
          <ul className="grid gap-2 text-sm">
            {payments.map((payment) => (
              <li key={payment.id} className={payment.cancelled ? "line-through opacity-70" : ""}>
                <Link href={`/payments/${payment.id}`} className="text-primary no-underline">{payment.receiptNumber}</Link>
                {" · "}
                {payment.paidOn} · {formatMad(payment.amountMad, ctx.locale)} · {payment.payerName}
              </li>
            ))}
          </ul>
        )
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
