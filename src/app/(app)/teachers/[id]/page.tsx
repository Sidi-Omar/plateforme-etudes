import { notFound, redirect } from "next/navigation";
import { ActionsMenu } from "@/components/actions-menu";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { RecordTabs } from "@/components/record-tabs";
import { SubmitButton } from "@/components/submit-button";
import { ErrorNote, Field, PageHeader } from "@/components/ui-bits";
import { Input } from "@/components/ui/input";
import { displayName } from "@/lib/names";
import { isDemoMode } from "@/lib/mode";
import { allowedTabs, resolveTab } from "@/lib/views";
import { resetAccountPassword, setTeacherActive, updateTeacher } from "@/server/actions";
import { canManage, listGroups, listTeachers, requireProfile } from "@/server/queries";
import Link from "next/link";

export default async function TeacherPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; password?: string; tab?: string }>;
}) {
  const ctx = await requireProfile();
  if (!canManage(ctx.profile.role)) redirect("/teachers");
  const { id } = await params;
  const query = await searchParams;
  const teacher = (await listTeachers()).find((item) => item.id === id);
  if (!teacher) notFound();
  const tab = resolveTab("teacher", ctx.profile.role, query.tab === "access" ? "profil" : query.tab);
  const tabs = allowedTabs("teacher", ctx.profile.role).map((item) => ({
    id: item.id,
    label: ctx.t(`view.tab.${item.id}`),
    href: `/teachers/${teacher.id}?tab=${item.id}`,
  }));
  const groups = tab === "groups" ? (await listGroups()).filter((group) => group.teacherId === teacher.id) : [];
  return (
    <div>
      <PageHeader title={displayName(teacher, ctx.locale)} hint={teacher.active ? ctx.t("teacher.active") : ctx.t("teacher.inactive")} />
      <ErrorNote code={query.error} t={ctx.t} />
      {query.password ? (
        <p className="mb-4 rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {ctx.t(isDemoMode() ? "life.passwordReset" : "life.passwordSent")}
        </p>
      ) : null}
      <RecordTabs tabs={tabs} current={tab} />
      {tab === "profil" ? (
        <div className="grid max-w-xl gap-4">
          <form action={updateTeacher} className="surface grid gap-4 card-edu">
            <input type="hidden" name="id" value={teacher.id} />
            <Field label={ctx.t("common.name")}>
              <Input name="full_name" dir="ltr" defaultValue={teacher.fullName} />
            </Field>
            <Field label={ctx.t("common.nameAr")}>
              <Input name="full_name_ar" dir="rtl" defaultValue={teacher.fullNameAr ?? ""} />
            </Field>
            <Field label={ctx.t("common.phone")}>
              <Input name="phone" dir="ltr" defaultValue={teacher.phone ?? ""} />
            </Field>
            <Field label={ctx.t("common.email")}>
              <Input name="email" type="email" dir="ltr" defaultValue={teacher.email ?? ""} />
            </Field>
            <SubmitButton label={ctx.t("common.save")} pendingLabel={ctx.t("common.saving")} />
          </form>
          <ActionsMenu label={ctx.t("chrome.more")}>
            <ConfirmSubmit
              action={setTeacherActive}
              fields={{ id: teacher.id, active: teacher.active ? "false" : "true" }}
              label={teacher.active ? ctx.t("teacher.deactivate") : ctx.t("teacher.activate")}
              title={ctx.t("life.confirmTitle")}
              body={ctx.t("life.confirmBody")}
              reasonLabel={teacher.active ? ctx.t("life.reason") : undefined}
              pending={ctx.t("common.saving")}
              cancelLabel={ctx.t("common.cancel")}
              variant={teacher.active ? "destructive" : "default"}
            />
          </ActionsMenu>
          <form action={resetAccountPassword} className="surface grid max-w-xl gap-4 card-edu">
            <h2>{ctx.t("life.resetPassword")}</h2>
            <input type="hidden" name="id" value={teacher.id} />
            <input type="hidden" name="next" value={`/teachers/${teacher.id}`} />
            {isDemoMode() ? (
              <Field label={ctx.t("teacher.password")}>
                <Input name="password" type="text" dir="ltr" />
              </Field>
            ) : (
              <p className="text-sm text-muted-foreground">{ctx.t("life.resetByEmail")}</p>
            )}
            <SubmitButton label={ctx.t("life.resetPassword")} pendingLabel={ctx.t("common.saving")} />
          </form>
        </div>
      ) : null}
      {tab === "groups" ? (
        groups.length === 0 ? (
          <p className="surface card-edu text-sm text-muted-foreground">{ctx.t("view.empty")}</p>
        ) : (
          <ul className="grid gap-2">
            {groups.map((group) => (
              <li key={group.id}>
                <Link href={`/groups/${group.id}`} className="surface block card-edu">
                  {displayName({ name: group.name, nameAr: group.nameAr }, ctx.locale)}
                  <span className="ms-2 text-sm text-muted-foreground">{group.memberCount}</span>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  );
}
