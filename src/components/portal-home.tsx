import { FEATURES } from "@/lib/features";
import { formatDate, formatMad } from "@/lib/core/dates";
import type { Locale } from "@/lib/i18n/types";
import type { Translator } from "@/lib/i18n/translate";
import { displayName } from "@/lib/names";
import type { PortalCard } from "@/server/queries";

export function PortalHome({
  cards,
  locale,
  t,
}: {
  cards: PortalCard[];
  locale: Locale;
  t: Translator;
}) {
  return (
    <div className="mx-auto grid max-w-lg gap-4" data-portal="readonly">
      <div>
        <h1 className="text-2xl font-semibold">{t("portal.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("portal.readonly")}</p>
      </div>
      {cards.length === 0 ? <p className="text-sm text-muted-foreground">{t("portal.empty")}</p> : null}
      {cards.map((card) => {
        const learner = card.learner;
        const reached = learner.level.reached;
        const validated = learner.level.validated;
        const group = learner.groups.map((item) => displayName(item, locale)).filter(Boolean).join(" · ");
        return (
          <article key={learner.id} className="grid gap-4 rounded-2xl border border-border bg-card p-4">
            <header>
              <h2 className="text-lg font-semibold">{displayName(learner, locale)}</h2>
              {group ? <p className="text-sm text-muted-foreground">{group}</p> : null}
            </header>
            <section>
              <h3 className="text-sm font-semibold">{t("portal.progress")}</h3>
              <p className="mt-1 text-sm">{t("portal.hizbs", { n: learner.level.hizbs })}</p>
              <p className="mt-1 text-sm">
                {t("portal.reached")}
                {" : "}
                {reached ? (locale === "ar" ? reached.labelAr : reached.labelFr) : t("level.none")}
              </p>
              <p className="mt-1 text-sm">
                {t("portal.validated")}
                {" : "}
                {validated ? (locale === "ar" ? validated.labelAr : validated.labelFr) : t("portal.pending")}
              </p>
            </section>
            {FEATURES.exams ? (
            <section>
                <h3 className="text-sm font-semibold">{t("portal.exams")}</h3>
                {card.exams.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">{t("portal.noExams")}</p> : null}
                <ul className="mt-1 grid gap-2">
                  {card.exams.map((exam) => (
                    <li key={exam.id} className="text-sm">
                      <span className="text-muted-foreground">{formatDate(exam.on, locale)}</span>
                      {" · "}
                      {locale === "ar" ? exam.tierAr : exam.tierFr}
                      {" · "}
                      {locale === "ar" ? exam.labelAr : exam.labelFr}
                      {" · "}
                      {exam.passed ? t("portal.passed") : t("portal.failed")}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <section>
              <h3 className="text-sm font-semibold">{t("portal.grades")}</h3>
              {card.grades.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">{t("portal.noGrades")}</p> : null}
              <ul className="mt-1 grid gap-2">
                {card.grades.map((grade) => (
                  <li key={grade.id} className="text-sm">
                    <span className="text-muted-foreground">{formatDate(grade.on, locale)}</span>
                    {" · "}
                    {locale === "ar" ? grade.lineAr : grade.lineFr}
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="text-sm font-semibold">{t("portal.revisions")}</h3>
              {card.revisions.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">{t("portal.noRevisions")}</p>
              ) : null}
              <ul className="mt-1 grid gap-2">
                {card.revisions.map((revision) => (
                  <li key={revision.hizb} className="flex items-baseline justify-between gap-3 text-sm">
                    <span>{locale === "ar" ? revision.lineAr : revision.lineFr}</span>
                    <span className="text-end text-muted-foreground">{formatDate(revision.on, locale)}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="text-sm font-semibold">{t("home.notesTitle")}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{t("home.separate")}</p>
              {card.home.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">{t("home.noNotes")}</p> : null}
              <ul className="mt-1 grid gap-2">
                {card.home.map((note) => (
                  <li key={`${note.on}-${note.hizb}-${note.status}`} className="text-sm">
                    {t("portal.hizb", { n: note.hizb })}
                    {" · "}
                    {t(note.known ? "home.known" : "home.review")}
                    {" · "}
                    {t("home.mark")}
                    <span className="ms-2 text-muted-foreground">{formatDate(note.on, locale)}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="text-sm font-semibold">{t("portal.absences")}</h3>
              {card.absences.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">{t("portal.noAbsences")}</p>
              ) : null}
              <ul className="mt-1 grid gap-2">
                {card.absences.map((absence) => (
                  <li key={`${absence.date}-${absence.groupName}`} className="text-sm">
                    {formatDate(absence.date, locale)}
                    {absence.groupName ? ` · ${displayName({ name: absence.groupName, nameAr: absence.groupNameAr }, locale)}` : ""}
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="text-sm font-semibold">{t("portal.payments")}</h3>
              {card.payments.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">{t("portal.noPayments")}</p>
              ) : null}
              <ul className="mt-1 grid gap-2">
                {card.payments.map((payment) => (
                  <li key={payment.id} className="flex items-baseline justify-between gap-3 text-sm">
                    <span>
                      {formatDate(payment.paidOn, locale)}
                      <span className="text-muted-foreground" dir="ltr">
                        {" "}
                        · {payment.receiptNumber}
                      </span>
                    </span>
                    <span>{formatMad(payment.amountMad, locale)}</span>
                  </li>
                ))}
              </ul>
            </section>
          </article>
        );
      })}
    </div>
  );
}
