import Link from "next/link";
import { redirect } from "next/navigation";
import { GroupForm } from "@/components/group-form";
import { ErrorNote, PageHeader } from "@/components/ui-bits";
import { canWriteDirectory, listEstablishments, listTeachers, requireProfile } from "@/server/queries";

export default async function NewGroupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const ctx = await requireProfile();
  if (!canWriteDirectory(ctx.profile.role)) redirect("/groups");
  const { error } = await searchParams;
  const [teachers, centers] = await Promise.all([
    listTeachers(),
    ctx.profile.role === "super_admin" ? listEstablishments() : Promise.resolve([]),
  ]);
  return (
    <div>
      <PageHeader title={ctx.t("group.new")} action={<Link href="/groups">{ctx.t("common.back")}</Link>} />
      <ErrorNote code={error} t={ctx.t} />
      <GroupForm teachers={teachers} establishments={centers} />
    </div>
  );
}
