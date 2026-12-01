import { DisplayForm } from "@/components/display-form";
import { DashboardToolbar } from "@/components/dashboard-toolbar";
import { ColumnChoices, SavedViewEditor } from "@/components/account-panels";
import { PageHeader } from "@/components/ui-bits";
import { allowedColumns, screensForRole } from "@/lib/views";
import { requireProfile } from "@/server/queries";
import { loadDashboard, loadDisplay, loadView } from "@/server/views";

export default async function AccountPage() {
  const ctx = await requireProfile();
  const screens = screensForRole(ctx.profile.role);
  const display = await loadDisplay(ctx.profile);
  const blocks = await loadDashboard(ctx.profile);
  const lists: { screen: (typeof screens)[number]; state: Awaited<ReturnType<typeof loadView>> }[] = [];
  for (const screen of screens) {
    lists.push({ screen, state: await loadView(ctx.profile, screen) });
  }
  const showBlocks = ctx.profile.role === "center_admin" || ctx.profile.role === "teacher";
  return (
    <div className="grid max-w-3xl gap-8">
      <PageHeader title={ctx.t("nav.account")} hint={ctx.t("account.hint")} />
      <section className="surface card-edu">
        <DisplayForm
          textSize={display.textSize}
          density={display.density}
          circle={display.circle}
          labels={{
            title: ctx.t("display.title"),
            text: ctx.t("display.text"),
            normal: ctx.t("display.normal"),
            large: ctx.t("display.large"),
            xlarge: ctx.t("display.xlarge"),
            density: ctx.t("display.density"),
            comfortable: ctx.t("display.comfortable"),
            compact: ctx.t("display.compact"),
            circle: ctx.t("display.circle"),
            circleHint: ctx.t("display.circleHint"),
            circle8: ctx.t("display.circle8"),
            circle16: ctx.t("display.circle16"),
          }}
        />
      </section>
      {showBlocks ? (
        <section>
          <h2 className="mb-3">{ctx.t("account.blocks")}</h2>
          <DashboardToolbar
            blocks={blocks}
            labels={Object.fromEntries(blocks.map((block) => [block.id, ctx.t(`view.block.${block.id}`)]))}
            upLabel={ctx.t("chrome.up")}
            downLabel={ctx.t("chrome.down")}
          />
        </section>
      ) : null}
      {lists.length > 0 ? <h2>{ctx.t("account.columns")}</h2> : null}
      {lists.map(({ screen, state }) => (
        <section key={screen} className="surface grid gap-4 card-edu">
          <h3>
            {ctx.t(
              screen === "centers" ? "nav.establishments" : screen === "unpaid" ? "view.block.unpaid" : `nav.${screen}`,
            )}
          </h3>
          <ColumnChoices
            screen={screen}
            columns={allowedColumns(screen, ctx.profile.role).map((column) => ({
              id: column.id,
              label: ctx.t(`view.col.${column.id}`),
            }))}
            visible={state.columns}
            sortKey={state.sortKey}
            sortDir={state.sortDir}
            filters={state.filters}
            pageSize={state.pageSize}
            resetLabel={ctx.t("view.reset")}
          />
          <h3>{ctx.t("account.views")}</h3>
          <SavedViewEditor
            screen={screen}
            views={state.views}
            canShare={state.canShare}
            columns={state.columns}
            sortKey={state.sortKey}
            sortDir={state.sortDir}
            filters={state.filters}
            labels={{
              name: ctx.t("view.name"),
              save: ctx.t("view.save"),
              rename: ctx.t("account.rename"),
              remove: ctx.t("account.remove"),
              share: ctx.t("view.shared"),
              empty: ctx.t("account.noViews"),
              current: ctx.t("account.current"),
            }}
          />
        </section>
      ))}
    </div>
  );
}
