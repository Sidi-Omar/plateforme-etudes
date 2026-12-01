import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AUDIT_CATEGORIES, auditReferences, describeAudit, type AuditLine } from "@/lib/audit-sentence";
import { displayName } from "@/lib/names";
import { auditLookups, listAudit, requireProfile } from "@/server/queries";

/** 1.2.4a: each operation is a readable sentence (who, what, on whom, where, before → after, when) with filters. */
export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ actor?: string; type?: string; day?: string }>;
}) {
  const ctx = await requireProfile();
  if (ctx.profile.role === "teacher") redirect("/");
  const query = await searchParams;
  const type = AUDIT_CATEGORIES.includes(query.type as never) ? query.type : "";
  const rows = await listAudit({ actor: query.actor, day: query.day });
  const lookups = await auditLookups(auditReferences(rows));
  const lines = rows
    .map((row) => describeAudit(row, lookups, ctx.t, ctx.locale))
    .filter((line): line is AuditLine => line != null && (!type || line.category === type))
    .slice(0, 150);
  const zone = ctx.establishment?.timezone || "Africa/Casablanca";
  const when = new Intl.DateTimeFormat(ctx.locale === "ar" ? "ar-MA" : "fr-MA", { dateStyle: "medium", timeStyle: "short", timeZone: zone });
  const filtered = Boolean(query.actor || type || query.day);
  const select = "flex min-h-11 w-full rounded-md border border-input bg-card px-2 text-sm";
  return (
    <div>
      <PageHeader title={ctx.t("audit.title")} />
      <form method="get" className="mb-4 grid gap-2 rounded-2xl bg-[#F4F6F9] p-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end" data-testid="audit-filters">
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{ctx.t("audit.filterActor")}</span>
          <select name="actor" defaultValue={query.actor ?? ""} className={select} data-testid="audit-actor">
            <option value="">{ctx.t("common.all")}</option>
            {lookups.authors.map((author) => (
              <option key={author.id} value={author.id}>
                {displayName(author, ctx.locale)} · {ctx.t(`role.${author.role}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{ctx.t("audit.filterType")}</span>
          <select name="type" defaultValue={type} className={select} data-testid="audit-type">
            <option value="">{ctx.t("common.all")}</option>
            {AUDIT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {ctx.t(`audit.cat.${category}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-muted-foreground">{ctx.t("audit.filterDay")}</span>
          <Input name="day" type="date" dir="ltr" defaultValue={query.day ?? ""} max={ctx.today.iso} data-testid="audit-day" />
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" variant="secondary">
            {ctx.t("dashboard.show")}
          </Button>
          {filtered ? (
            <a href="/audit" className="text-sm text-primary">
              {ctx.t("audit.clear")}
            </a>
          ) : null}
        </div>
      </form>
      {lines.length === 0 ? <p className="text-sm text-muted-foreground">{ctx.t(filtered ? "audit.emptyFiltered" : "audit.empty")}</p> : null}
      <ul className="grid gap-2" data-testid="audit-list">
        {lines.map((line) => (
          <li key={line.id} className="card-edu px-4 py-3 text-sm" data-testid="audit-line" data-category={line.category}>
            <p className="leading-relaxed">
              <strong className="text-[#1F3A5F]">{line.who}</strong> {line.text}
            </p>
            {line.detail ? <p className="mt-0.5 text-[#1F3A5F]">{line.detail}</p> : null}
            {line.context ? <p className="mt-0.5 text-muted-foreground">{line.context}</p> : null}
            {line.changes.length ? (
              <ul className="mt-1 grid gap-0.5" data-testid="audit-changes">
                {line.changes.map((change, index) => (
                  <li key={index}>
                    <span className="text-muted-foreground">{change.field} : </span>
                    {change.before ? (
                      <>
                        <span>{change.before}</span>
                        <span className="mx-1" aria-hidden>
                          {ctx.locale === "ar" ? "←" : "→"}
                        </span>
                      </>
                    ) : null}
                    <strong>{change.after}</strong>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="mt-1 text-xs text-muted-foreground">{when.format(new Date(line.at))}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
