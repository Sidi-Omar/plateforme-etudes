import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CenterLogoForm } from "@/components/center-logo-form";
import { CenterMark } from "@/components/center-mark";
import { CenterConfigPanel } from "@/components/center-config";
import { RecordTabs } from "@/components/record-tabs";
import { centerConfig } from "@/server/center-config";
import { ErrorNote, Field, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { saveCenterMotto } from "@/server/actions/centers";
import { displayName } from "@/lib/names";
import { requireProfile } from "@/server/queries";
import { LOGO_VERSION_COOKIE, logoUrl } from "@/server/logo";

export default async function CenterPage({ searchParams }: { searchParams: Promise<{ error?: string; tab?: string }> }) {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "center_admin" || !ctx.establishment) redirect("/");
  const query = await searchParams;
  const logoVersion = (await cookies()).get(LOGO_VERSION_COOKIE)?.value ?? null;
  const name = displayName({ fullName: ctx.establishment.name, fullNameAr: ctx.establishment.nameAr }, ctx.locale);
  const labels = {
    title: ctx.t("logo.title"),
    hint: ctx.t("logo.hint"),
    upload: ctx.t("logo.upload"),
    replace: ctx.t("logo.replace"),
    remove: ctx.t("logo.remove"),
    empty: ctx.t("logo.empty"),
    saving: ctx.t("common.saving"),
    tooBig: ctx.t("logo.tooBig"),
  };
  const tab = query.tab === "config" ? "config" : "fiche";
  const tabs = [
    { id: "fiche", label: ctx.t("view.tab.fiche"), href: "/center" },
    { id: "config", label: ctx.t("view.tab.config"), href: "/center?tab=config" },
  ];
  if (tab === "config") {
    const config = await centerConfig(ctx.establishment.id);
    return (
      <div className="max-w-5xl">
        <PageHeader title={ctx.t("nav.center")} hint={name} />
        <ErrorNote code={query.error} t={ctx.t} />
        <RecordTabs tabs={tabs} current={tab} />
        <CenterConfigPanel
          establishmentId={ctx.establishment.id}
          config={config}
          next="/center?tab=config"
          t={ctx.t}
          locale={ctx.locale}
          logo={{
            name,
            src: ctx.establishment.logoPath ? logoUrl(ctx.establishment.id, logoVersion) : null,
            hasLogo: Boolean(ctx.establishment.logoPath),
            labels,
          }}
        />
      </div>
    );
  }
  return (
    <div className="max-w-2xl">
      <PageHeader title={ctx.t("nav.center")} hint={name} />
      <ErrorNote code={query.error} t={ctx.t} />
      <RecordTabs tabs={tabs} current={tab} />
      <div className="mb-4 flex items-center gap-3">
        <CenterMark
          name={name}
          src={ctx.establishment.logoPath ? logoUrl(ctx.establishment.id, logoVersion) : null}
          className="size-16 text-lg"
        />
        <p className="text-sm text-muted-foreground">{ctx.establishment.city ?? ctx.t("common.none")}</p>
      </div>
      <form action={saveCenterMotto} className="mb-6 grid gap-3">
        <input type="hidden" name="establishment_id" value={ctx.establishment.id} />
        <Field label={ctx.t("establishment.motto")}>
          <Input name="motto" dir="auto" defaultValue={ctx.establishment.motto ?? ""} />
        </Field>
        <div>
          <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
        </div>
      </form>
      <CenterLogoForm establishmentId={ctx.establishment.id} hasLogo={Boolean(ctx.establishment.logoPath)} labels={labels} />
      <p className="mt-6 text-sm text-muted-foreground">{ctx.t("export.hint")}</p>
      <a className="mt-2 inline-flex min-h-11 items-center text-sm text-primary" href="/export">
        {ctx.t("export.download")}
      </a>
    </div>
  );
}
