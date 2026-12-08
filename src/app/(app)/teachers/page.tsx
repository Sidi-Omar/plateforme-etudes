import { redirect } from "next/navigation";
import { DataTable } from "@/components/data-table";
import { ErrorNote } from "@/components/ui-bits";
import { SummaryStrip } from "@/components/compact-bits";
import { PrintButton } from "@/components/print-button";
import { AddTeacherDialog } from "@/components/add-dialogs";
import { Input } from "@/components/ui/input";
import { displayName } from "@/lib/names";
import { isDemoMode } from "@/lib/mode";
import { allowedColumns } from "@/lib/views";
import { markTeacherPresence } from "@/server/actions/sessions";
import { teacherPresence } from "@/server/center-config";
import { Button } from "@/components/ui/button";
import { canManage, listEstablishments, listTeachers, requireProfile } from "@/server/queries";
import { loadView } from "@/server/views";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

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
  // 1.6.8: compact list like the learners: tools, green strip, status chips, two-line cards.
  const activeCount = teachers.filter((teacher) => teacher.active).length;
  return (
    <div>
      <h1 className="sr-only">{ctx.t("teacher.title")}</h1>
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
        compact
        toolbar={
          <>
            <PrintButton label={ctx.t("common.print")} iconOnly />
            <AddTeacherDialog
              establishments={centers.map((center) => ({ id: center.id, name: center.name, nameAr: center.nameAr }))}
              demo={isDemoMode()}
              shortLabel={ctx.t("common.new")}
            />
          </>
        }
        summary={
          <SummaryStrip
            testId="teacher-summary"
            items={[
              { testId: "teachers-total", value: String(teachers.length), label: ctx.t("teacher.statTotalShort") },
              { testId: "teachers-active", value: String(activeCount), label: ctx.t("teacher.statActiveShort") },
              { testId: "teachers-inactive", value: String(teachers.length - activeCount), label: ctx.t("teacher.statInactiveShort") },
            ]}
          />
        }
        chips={{
          filterId: "status",
          label: ctx.t("common.status"),
          allLabel: ctx.t("common.all"),
          allCount: teachers.length,
          options: [
            { value: "active", label: ctx.t("teacher.active"), count: activeCount },
            { value: "inactive", label: ctx.t("teacher.inactive"), count: teachers.length - activeCount },
          ],
        }}
        compactCard={{ sub: "phone", meta: "status" }}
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
            <Table className="w-full text-sm">
              <TableHeader>
                <TableRow className="bg-primary text-primary-foreground">
                  <TableHead className="px-3 py-2 text-start font-medium">{ctx.t("config.teacher")}</TableHead>
                  <TableHead className="px-3 py-2 text-end font-medium">{ctx.t("presence.sessions")}</TableHead>
                  <TableHead className="px-3 py-2 text-start font-medium">{ctx.t("presence.title")}</TableHead>
                  <TableHead className="px-3 py-2" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {presence.map((row) => (
                  <TableRow key={row.id} className="border-t border-border">
                    <TableCell className="px-3 py-1.5">{displayName(row, ctx.locale)}</TableCell>
                    <TableCell className="px-3 py-1.5 text-end">{row.sessions}</TableCell>
                    <TableCell className="px-3 py-1.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          row.present === true
                            ? "bg-accent text-accent-foreground"
                            : row.present === false
                              ? "bg-danger-soft text-destructive"
                              : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {ctx.t(row.present === true ? "presence.present" : row.present === false ? "presence.absent" : "presence.none")}
                      </span>
                    </TableCell>
                    <TableCell className="px-3 py-1.5">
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
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
