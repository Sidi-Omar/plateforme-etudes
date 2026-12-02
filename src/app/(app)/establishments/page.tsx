import Link from "next/link";
import { redirect } from "next/navigation";
import { CenterLogoForm } from "@/components/center-logo-form";
import { CenterConfigPanel } from "@/components/center-config";
import { centerConfig } from "@/server/center-config";
import { DataTable } from "@/components/data-table";
import { RecordTabs } from "@/components/record-tabs";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { ErrorNote, Field, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { displayName } from "@/lib/names";
import { allowedColumns, allowedTabs, resolveTab } from "@/lib/views";
import { archiveEstablishment, deleteEstablishment, saveEstablishment, saveRiwayah, updateEstablishment } from "@/server/actions/centers";
import { saveDirector, setDirectorActive } from "@/server/actions/staff";
import { listDirectors, listEstablishments, requireProfile } from "@/server/queries";
import { loadView } from "@/server/views";

export default async function EstablishmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; center?: string; tab?: string }>;
}) {
  const ctx = await requireProfile();
  if (ctx.profile.role !== "super_admin") redirect("/");
  const query = await searchParams;
  const [centers, state] = await Promise.all([listEstablishments(), loadView(ctx.profile, "centers")]);
  const center = centers.find((item) => item.id === query.center) ?? null;
  const tab = center ? resolveTab("center", ctx.profile.role, query.tab) : "";
  const directors = center && tab === "directors" ? await listDirectors(center.id) : [];
  const config = center && tab === "settings" ? await centerConfig(center.id) : null;
  const tabs = allowedTabs("center", ctx.profile.role).map((item) => ({
    id: item.id,
    label: ctx.t(`view.tab.${item.id}`),
    href: `/establishments?center=${center?.id}&tab=${item.id}`,
  }));
  const columns = allowedColumns("centers", ctx.profile.role).map((column) => ({
    id: column.id,
    label: ctx.t(`view.col.${column.id}`),
  }));
  return (
    <div>
      <PageHeader title={ctx.t("establishment.title")} />
      <ErrorNote code={query.error} t={ctx.t} />
      {query.created ? <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{ctx.t("establishment.created")}</p> : null}
      <DataTable
        screen="centers"
        path="/establishments"
        columns={columns}
        visible={state.columns}
        sortKey={state.sortKey}
        sortDir={state.sortDir}
        pageSize={state.pageSize}
        views={state.views}
        filterValues={state.filters}
        filters={[
          {
            id: "status",
            label: ctx.t("common.status"),
            options: [
              { value: "active", label: ctx.t("teacher.active") },
              { value: "inactive", label: ctx.t("life.archived") },
            ],
          },
        ]}
        rows={centers.map((item) => ({
          id: item.id,
          href: `/establishments?center=${item.id}&tab=fiche`,
          match: { status: item.active ? "active" : "inactive" },
          icons: [
            { href: `/establishments?center=${item.id}&tab=fiche`, label: ctx.t("common.view"), kind: "view" as const },
            { href: `/establishments?center=${item.id}&tab=fiche`, label: ctx.t("common.edit"), kind: "edit" as const },
            {
              label: ctx.t("common.delete"),
              kind: "delete" as const,
              confirm: {
                action: deleteEstablishment,
                fields: { id: item.id },
                title: ctx.t("establishment.deleteTitle", { name: item.name }),
                body: ctx.t(item.active ? "establishment.deleteArchive" : "establishment.deleteForever"),
                pending: ctx.t("common.saving"),
                cancelLabel: ctx.t("common.cancel"),
                confirmName: { label: ctx.t("establishment.deleteType", { name: item.name }), expected: item.name },
              },
            },
          ],
          cells: {
            name: displayName({ fullName: item.name, fullNameAr: item.nameAr }, ctx.locale),
            city: item.city ?? "",
            learners: String(item.learners),
            phone: item.phone ?? "",
            status: item.active ? ctx.t("teacher.active") : ctx.t("life.archived"),
          },
        }))}
      />
      {center ? (
        <section className="mt-8">
          <h2 className="text-xl font-semibold">{displayName({ fullName: center.name, fullNameAr: center.nameAr }, ctx.locale)}</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            {center.city ?? ctx.t("common.none")} · {center.learners}
            {center.active ? "" : ` · ${ctx.t("life.archived")}`}
          </p>
          <RecordTabs tabs={tabs} current={tab} />
          {tab === "fiche" ? (
            <form action={updateEstablishment} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={center.id} />
              <Field label={ctx.t("common.name")}>
                <Input name="name" dir="ltr" defaultValue={center.name} required />
              </Field>
              <Field label={ctx.t("common.nameAr")}>
                <Input name="name_ar" dir="rtl" defaultValue={center.nameAr ?? ""} />
              </Field>
              <Field label={ctx.t("establishment.city")}>
                <Input name="city" defaultValue={center.city ?? ""} />
              </Field>
              <Field label={ctx.t("common.phone")}>
                <Input name="phone" dir="ltr" defaultValue={center.phone ?? ""} />
              </Field>
              <Field label={ctx.t("common.email")}>
                <Input name="email" type="email" dir="ltr" defaultValue={center.email ?? ""} />
              </Field>
              <Field label={ctx.t("establishment.motto")}>
                <Input name="motto" dir="auto" defaultValue={center.motto ?? ""} />
              </Field>
              <div className="sm:col-span-2">
                <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
              </div>
            </form>
          ) : null}
          {tab === "fiche" ? (
            <p className="text-sm">
              <a className="inline-flex min-h-11 items-center text-primary" href={`/export?center=${center.id}`}>
                {ctx.t("export.download")}
              </a>
            </p>
          ) : null}
          {tab === "fiche" ? (
            <CenterLogoForm
              establishmentId={center.id}
              hasLogo={Boolean(center.logoPath)}
              labels={{
                title: ctx.t("logo.title"),
                hint: ctx.t("logo.hint"),
                upload: ctx.t("logo.upload"),
                replace: ctx.t("logo.replace"),
                remove: ctx.t("logo.remove"),
                empty: ctx.t("logo.empty"),
                saving: ctx.t("common.saving"),
                tooBig: ctx.t("logo.tooBig"),
              }}
            />
          ) : null}
          {tab === "directors" ? (
            <div>
              <ul className="grid gap-2">
                {directors.map((director) => (
                  <li key={director.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                    <p className="font-medium">{displayName(director, ctx.locale)}</p>
                    <p className="text-muted-foreground" dir="ltr">{director.email} · {director.phone}</p>
                    <form action={saveDirector} className="mt-2 grid gap-2 sm:grid-cols-2">
                      <input type="hidden" name="id" value={director.id} />
                      <input type="hidden" name="establishment_id" value={center.id} />
                      <Input name="full_name" dir="ltr" defaultValue={director.fullName} required />
                      <Input name="full_name_ar" dir="rtl" defaultValue={director.fullNameAr ?? ""} />
                      <Input name="phone" dir="ltr" defaultValue={director.phone ?? ""} />
                      <Input name="email" type="email" dir="ltr" defaultValue={director.email ?? ""} />
                      <button className="text-sm text-primary sm:col-span-2" type="submit">{ctx.t("common.save")}</button>
                    </form>
                    <div className="mt-2">
                      <ConfirmSubmit
                        action={setDirectorActive}
                        fields={{ id: director.id, active: director.active ? "false" : "true" }}
                        label={director.active ? ctx.t("teacher.deactivate") : ctx.t("teacher.activate")}
                        title={ctx.t("life.confirmTitle")}
                        body={ctx.t("life.confirmBody")}
                        reasonLabel={director.active ? ctx.t("life.reason") : undefined}
                        pending={ctx.t("common.saving")}
                        cancelLabel={ctx.t("common.cancel")}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <form action={saveDirector} className="mt-3 grid gap-2 sm:grid-cols-2">
                <h3 className="sm:col-span-2 text-sm font-medium">{ctx.t("life.addDirector")}</h3>
                <input type="hidden" name="establishment_id" value={center.id} />
                <Input name="full_name" dir="ltr" placeholder={ctx.t("common.name")} required />
                <Input name="full_name_ar" dir="rtl" placeholder={ctx.t("common.nameAr")} />
                <Input name="phone" dir="ltr" placeholder={ctx.t("common.phone")} />
                <Input name="email" type="email" dir="ltr" placeholder={ctx.t("common.email")} required />
                <Input name="password" type="text" dir="ltr" minLength={8} placeholder={ctx.t("teacher.password")} required />
                <button className="text-sm text-primary" type="submit">{ctx.t("common.create")}</button>
              </form>
            </div>
          ) : null}
          {tab === "settings" ? (
            <div className="grid gap-4">
              <form action={saveRiwayah} className="flex flex-wrap items-center gap-2">
                <Select name="riwayah" defaultValue={center.riwayah} aria-label={ctx.t("memo.reading")}>
                  <option value="warsh">{ctx.t("memo.warsh")}</option>
                  <option value="hafs">{ctx.t("memo.hafs")}</option>
                </Select>
                <input type="hidden" name="establishment_id" value={center.id} />
                <input type="hidden" name="next" value={`/establishments?center=${center.id}&tab=settings`} />
                <button className="text-sm text-primary" type="submit">{ctx.t("common.save")}</button>
              </form>
              <ConfirmSubmit
                action={archiveEstablishment}
                fields={{ id: center.id, active: center.active ? "false" : "true" }}
                label={center.active ? ctx.t("life.archive") : ctx.t("life.restore")}
                title={ctx.t("life.confirmTitle")}
                body={ctx.t("life.confirmBody")}
                reasonLabel={center.active ? ctx.t("life.reason") : undefined}
                pending={ctx.t("common.saving")}
                cancelLabel={ctx.t("common.cancel")}
              />
              {config ? (
                <div className="mt-4 border-t border-border pt-6">
                  <CenterConfigPanel
                    establishmentId={center.id}
                    config={config}
                    next={`/establishments?center=${center.id}&tab=settings`}
                    t={ctx.t}
                    locale={ctx.locale}
                    logo={{
                      name: displayName({ fullName: center.name, fullNameAr: center.nameAr }, ctx.locale),
                      src: center.logoPath ? `/logo/${center.id}` : null,
                      hasLogo: Boolean(center.logoPath),
                      labels: {
                        title: ctx.t("logo.title"),
                        hint: ctx.t("logo.hint"),
                        upload: ctx.t("logo.upload"),
                        replace: ctx.t("logo.replace"),
                        remove: ctx.t("logo.remove"),
                        empty: ctx.t("logo.empty"),
                        saving: ctx.t("common.saving"),
                        tooBig: ctx.t("logo.tooBig"),
                      },
                    }}
                  />
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
      <form action={saveEstablishment} className="mt-8 grid gap-4 card-edu p-4">
        <h2 className="font-semibold">{ctx.t("establishment.new")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={ctx.t("common.nameAr")}>
            <Input name="name_ar" dir="rtl" />
          </Field>
          <Field label={ctx.t("common.name")}>
            <Input name="name" dir="ltr" required />
          </Field>
          <Field label={ctx.t("establishment.city")}>
            <Input name="city" />
          </Field>
        </div>
        <h3 className="font-medium">{ctx.t("establishment.admin")}</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={ctx.t("common.nameAr")}>
            <Input name="admin_name_ar" dir="rtl" />
          </Field>
          <Field label={ctx.t("common.name")}>
            <Input name="admin_name" dir="ltr" required />
          </Field>
          <Field label={ctx.t("common.phone")}>
            <Input name="admin_phone" dir="ltr" />
          </Field>
          <Field label={ctx.t("common.email")}>
            <Input name="admin_email" type="email" dir="ltr" required />
          </Field>
          <Field label={ctx.t("teacher.password")}>
            <Input name="admin_password" type="text" dir="ltr" minLength={8} required />
          </Field>
        </div>
        <SubmitButton label={ctx.t("common.create")} pendingLabel={ctx.t("common.saving")} />
      </form>
      <p className="mt-4 text-sm">
        <Link href="/" className="text-primary">{ctx.t("nav.dashboard")}</Link>
      </p>
    </div>
  );
}
