import { redirect } from "next/navigation";
import { DataTable } from "@/components/data-table";
import { ErrorNote, Field, PageHeader } from "@/components/ui-bits";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { displayName } from "@/lib/names";
import { isDemoMode } from "@/lib/mode";
import { allowedColumns } from "@/lib/views";
import { markTeacherPresence, saveTeacher } from "@/server/actions";
import { teacherPresence } from "@/server/center-config";
import { Button } from "@/components/ui/button";
import { canManage, listEstablishments, listTeachers, requireProfile } from "@/server/queries";
import { loadView } from "@/server/views";

export default async function TeachersPage({ searchParams }: { searchParams: Promise<{ error?: string; date?: string }> }) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) redirect("/");
  const { error, date: askedDate } = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(askedDate ?? "") ? askedDate! : ctx.today.iso;
  const centerId = ctx.profile.role === "center_admin" ? ctx.profile.establishmentId : null;
  const presence = centerId ? await teacherPresence(centerId, date) : [];
  const [teachers, centers, state] = await Promise.all([
    listTeachers(),
    ctx.profile.role === "super_admin" ? listEstablishments() : Promise.resolve([]),
    loadView(ctx.profile, "teachers"),
  ]);
  const columns = allowedColumns("teachers", ctx.profile.role).map((column) => ({
    id: column.id,
    label: ctx.t(`view.col.${column.id}`),
  }));
  return (
    <div>
      <PageHeader title={ctx.t("teacher.title")} />
      <ErrorNote code={error} t={ctx.t} />
      <DataTable
        screen="teachers"
        path="/teachers"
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
              { value: "inactive", label: ctx.t("teacher.inactive") },
            ],
          },
        ]}
        rows={teachers.map((teacher) => ({
          id: teacher.id,
          href: teacher.login === false ? undefined : `/teachers/${teacher.id}`,
          match: { status: teacher.active ? "active" : "inactive" },
          icons: teacher.login === false
            ? []
            : [
                { href: `/teachers/${teacher.id}`, label: ctx.t("common.view"), kind: "view" as const },
                { href: `/teachers/${teacher.id}?tab=profil`, label: ctx.t("common.edit"), kind: "edit" as const },
              ],
          cells: {
            name: teacher.duty ? `${displayName(teacher, ctx.locale)} · ${teacher.duty}` : displayName(teacher, ctx.locale),
            phone: teacher.phone ?? "",
            email: teacher.email ?? "",
            status: teacher.active ? ctx.t("teacher.active") : ctx.t("teacher.inactive"),
          },
        }))}
      />
      {centerId ? (
        <section className="mt-8" data-testid="teacher-presence">
          <h2 className="mb-3 text-lg font-semibold">{ctx.t("presence.title")}</h2>
          <form method="get" className="mb-3 flex flex-wrap items-center gap-2">
            <Input name="date" type="date" dir="ltr" defaultValue={date} max={ctx.today.iso} className="w-auto" aria-label={ctx.t("config.date")} />
            <Button type="submit" variant="secondary">
              {ctx.t("dashboard.show")}
            </Button>
          </form>
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-primary text-white">
                  <th className="px-3 py-2 text-start font-medium">{ctx.t("config.teacher")}</th>
                  <th className="px-3 py-2 text-end font-medium">{ctx.t("presence.sessions")}</th>
                  <th className="px-3 py-2 text-start font-medium">{ctx.t("presence.title")}</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {presence.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="px-3 py-1.5">{displayName(row, ctx.locale)}</td>
                    <td className="px-3 py-1.5 text-end">{row.sessions}</td>
                    <td className="px-3 py-1.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          row.present === true
                            ? "bg-accent text-accent-foreground"
                            : row.present === false
                              ? "bg-[#FDECEC] text-[#9B2C2C]"
                              : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {ctx.t(row.present === true ? "presence.present" : row.present === false ? "presence.absent" : "presence.none")}
                      </span>
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex justify-end gap-1">
                        {(["true", "false"] as const).map((value) => (
                          <form key={value} action={markTeacherPresence}>
                            <input type="hidden" name="establishment_id" value={centerId} />
                            <input type="hidden" name="teacher_id" value={row.id} />
                            <input type="hidden" name="date" value={date} />
                            <input type="hidden" name="present" value={value} />
                            <input type="hidden" name="next" value={`/teachers?date=${date}`} />
                            <Button
                              type="submit"
                              variant={(value === "true") === row.present ? "default" : "secondary"}
                              className="min-h-8 h-8 px-3 text-xs"
                            >
                              {ctx.t(value === "true" ? "presence.present" : "presence.absent")}
                            </Button>
                          </form>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      <form action={saveTeacher} className="mt-8 grid gap-4 card-edu p-4">
        <h2 className="font-semibold">{ctx.t("teacher.new")}</h2>
        {centers.length === 1 ? <input type="hidden" name="establishment_id" value={centers[0].id} /> : null}
        {centers.length > 1 ? (
          <Field label={ctx.t("establishment.title")}>
            <select name="establishment_id" defaultValue={centers[0].id} className="rounded-md border border-border bg-background px-3 py-2">
              {centers.map((center) => (
                <option key={center.id} value={center.id}>
                  {displayName(center, ctx.locale)}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={ctx.t("common.nameAr")}>
            <Input name="full_name_ar" dir="rtl" />
          </Field>
          <Field label={ctx.t("common.name")}>
            <Input name="full_name" dir="ltr" />
          </Field>
          <Field label={ctx.t("teacher.duty")}>
            <Input name="duty" list="staff-duties" defaultValue={ctx.locale === "ar" ? "أستاذ" : "Professeur"} />
            <datalist id="staff-duties">
              <option value="أستاذ" />
              <option value="Professeur" />
              <option value="مراقب" />
              <option value="Surveillant" />
              <option value="متدرب" />
              <option value="Apprenti" />
            </datalist>
          </Field>
          <Field label={`${ctx.t("common.phone")} · ${ctx.t("common.optional")}`}>
            <Input name="phone" dir="ltr" />
          </Field>
          <Field label={`${ctx.t("common.email")} · ${ctx.t("common.optional")}`}>
            <Input name="email" type="email" dir="ltr" />
          </Field>
          {isDemoMode() ? (
            <Field label={`${ctx.t("teacher.password")} · ${ctx.t("common.optional")}`}>
              <Input name="password" type="text" dir="ltr" />
            </Field>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{ctx.t("learner.nameHint")} {ctx.t(isDemoMode() ? "teacher.passwordHint" : "teacher.inviteHint")}</p>
        <SubmitButton label={ctx.t("teacher.new")} pendingLabel={ctx.t("common.saving")} />
      </form>
    </div>
  );
}
