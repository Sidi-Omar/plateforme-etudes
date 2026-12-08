import Link from "next/link";
import { notFound } from "next/navigation";
import { HomeDeclareForm } from "@/components/home-declare-form";
import { HomeGuide } from "@/components/home-guide";
import { HomeProgressView } from "@/components/home-progress-view";
import { HomeTabs } from "@/components/home-tabs";
import { HomeMapForm } from "@/components/home-map-form";
import { LocaleSwitch } from "@/components/locale-switch";
import { SubmitButton } from "@/components/submit-button";
import { formatDate, zonedToday } from "@/lib/core/dates";
import { asDate } from "@/lib/db/map";
import { withOwner } from "@/lib/db/client";
import { translate } from "@/lib/i18n";
import { getLocale } from "@/lib/i18n/locale";
import { displayName } from "@/lib/names";
import { formatHomeRevisionRange, groupHomeRevisions } from "@/modules/quran/home-revision";
import { hizbNamesAr } from "@/modules/quran/hizb-names";
import { acceptHomeLink } from "@/server/actions/home-revisions";
import { homeProgress } from "@/server/queries/home-progress";

// 1.6.9: never hold a parent more than 15 s (the database calls give up after 10 s).
export const maxDuration = 15;

const STATUSES = new Set(["invalid", "revoked", "disabled", "future", "range", "limit", "rate", "consent", "note"]);

type LookupRow = {
  status: string;
  given_name: string | null;
  given_name_ar: string | null;
  consented: boolean;
  center_name: string | null;
  center_name_ar: string | null;
  learner_name: string | null;
  learner_name_ar: string | null;
};

type RecentRow = {
  evaluated_on: string;
  hizb: number;
  note: string | null;
  home_status: string;
  created_at: string | Date;
};

export default async function HomeRevisionPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ sent?: string; error?: string; tab?: string }>;
}) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  const query = await searchParams;
  const locale = await getLocale();
  const t = translate(locale);
  const rows = await withOwner((db) =>
    db.query<LookupRow>(
      `select status, given_name, given_name_ar, consented, center_name, center_name_ar, learner_name, learner_name_ar
       from public.home_revision_lookup($1)`,
      [token],
    ),
    { read: true },
  );
  const row = rows[0];
  const status = row?.status ?? "invalid";
  const learner =
    displayName({ fullName: row?.learner_name ?? "", fullNameAr: row?.learner_name_ar ?? null }, locale) ||
    (locale === "ar" ? row?.given_name_ar || row?.given_name : row?.given_name) ||
    "";
  const center = displayName({ fullName: row?.center_name ?? "", fullNameAr: row?.center_name_ar ?? null }, locale);
  const consented = Boolean(row?.consented);
  const error = STATUSES.has(query.error ?? "") ? query.error : null;
  // 1.5.0: one personal link, two tabs: declare home revisions, or see the learner's progress.
  const tab = query.tab === "avancement" ? "avancement" : "revisions";
  // Both tabs use the 60-hizb map: Avancement shows it, Révisions only lets acquired hizbs be picked.
  const progress = status === "ok" && consented ? await homeProgress(token) : null;
  const recent =
    status === "ok" && tab === "revisions"
      ? await withOwner((db) =>
          db.query<RecentRow>(
            `select evaluated_on, hizb, note, home_status, created_at from public.list_home_revisions_for_token($1)`,
            [token],
          ),
          { read: true },
        )
      : [];
  return (
    <main className="mx-auto grid min-h-screen max-w-lg gap-4 px-4 py-6" data-testid="home-public-page">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {center ? <p className="text-sm text-muted-foreground">{center}</p> : null}
          <h1 className="text-xl font-semibold">{t("home.title")}</h1>
        </div>
        <LocaleSwitch />
      </div>
      {status !== "ok" ? (
        <p className="card-edu p-4 text-sm">{t(`home.${status}`)}</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t("home.hello", { name: learner })}</p>
          {consented ? (
            <>
              {/* 1.6.6: what the page is for (open on the first visit), then the tabs with a loading state. */}
              <HomeGuide title={t("home.guideTitle")} lines={["guideRevisions", "guideProgress", "guideNoChange", "guideUse", "guideTruth"].map((key) => t(`home.${key}`))} />
              <HomeTabs
                current={tab}
                label={t("home.tabs")}
                loadingLabel={t("home.loading")}
                tabs={[
                  { key: "revisions", href: `/r/${token}`, label: t("home.tabRevisions") },
                  { key: "avancement", href: `/r/${token}?tab=avancement`, label: t("home.tabProgress") },
                ]}
              />
            </>
          ) : null}
          {progress && tab === "avancement" ? (
            progress.status === "none" ? (
              <p className="card-edu p-4 text-sm">{t(`home.${STATUSES.has(progress.reason) ? progress.reason : "invalid"}`)}</p>
            ) : (
              <HomeProgressView progress={progress} locale={locale} t={t} />
            )
          ) : null}
          {tab === "revisions" && query.sent ? (
            <p className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary" data-testid="home-sent">
              {t("home.sent")}
            </p>
          ) : null}
          {tab === "revisions" && error ? <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm">{t(`home.${error}`)}</p> : null}
          {consented && tab === "avancement" ? null : consented ? (
            progress?.status === "ok" ? (
              <HomeMapForm token={token} today={progress.today} board={progress.board} names={hizbNamesAr()} homeDays={progress.homeDays} />
            ) : (
              <HomeDeclareForm token={token} today={zonedToday().iso} names={hizbNamesAr()} />
            )
          ) : (
            <form action={acceptHomeLink} className="grid gap-4 card-edu p-4">
              <h2 className="text-lg font-semibold">{t("home.consentTitle")}</h2>
              <label className="flex items-start gap-3 text-sm">
                <input className="mt-1 size-5" type="checkbox" name="accepted" required />
                <span>{t("home.consentBody")}</span>
              </label>
              <p className="text-sm">
                <Link href="/confidentialite" className="text-primary">
                  {t("privacy.title")}
                </Link>
              </p>
              <input type="hidden" name="token" value={token} />
              <SubmitButton label={t("home.consentAccept")} pendingLabel={t("home.send")} />
            </form>
          )}
          {tab === "revisions" && recent.length ? (
            <section className="grid gap-2" data-testid="home-recent">
              <h2 className="font-semibold">{t("home.recentTitle")}</h2>
              <p className="text-sm text-muted-foreground">{t("home.recentHint")}</p>
              <ul className="grid gap-2 text-sm">
                {groupHomeRevisions(
                  recent.map((item, index) => ({
                    id: `${item.evaluated_on}-${item.hizb}-${index}`,
                    learnerId: "self",
                    on: asDate(item.evaluated_on) ?? "",
                    createdAt: item.created_at instanceof Date ? item.created_at.toISOString() : String(item.created_at ?? ""),
                    hizb: Number(item.hizb),
                    note: item.note,
                    status: item.home_status,
                  })),
                ).map((batch) => {
                  const label = formatHomeRevisionRange(batch.hizbs, locale);
                  // 1.6.6: one sentence per sending: « Le 17/11, révision déclarée : hizbs 1 et 2 · confirmée par le professeur ».
                  const statusKey = batch.status === "confirmed" ? "home.sentConfirmed" : "home.sentPending";
                  return (
                    <li key={`${batch.on}-${batch.createdAt}`} className="card-edu px-3 py-2" data-testid="home-recent-item">
                      <p>
                        {t("home.sentLine", { date: formatDate(batch.on, locale) })}{" "}
                        {locale === "ar" ? <bdi dir="rtl">{label}</bdi> : label}
                      </p>
                      <p className="text-xs text-muted-foreground">{t(statusKey)}</p>
                      {batch.note ? <p className="mt-0.5 text-muted-foreground">{batch.note}</p> : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}
