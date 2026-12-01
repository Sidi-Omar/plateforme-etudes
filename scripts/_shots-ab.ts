import { chromium, type Page } from "@playwright/test";
import { DEMO_PASSWORD } from "../src/lib/mode.ts";
const BASE = process.env.BASE ?? "http://127.0.0.1:3613";
const lot = process.argv[2] ?? "A";
const OUT = `/workspace/plateforme/lots-AB/lot-${lot}`;
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
async function session(email: string, locale: "fr" | "ar") {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addCookies([{ name: "platform_locale", value: locale, url: BASE }]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(180000);
  await page.goto(BASE + "/login");
  const form = page.locator('form:has(input[name="password"])');
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="password"]').fill(DEMO_PASSWORD);
  await form.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 180000 });
  return page;
}
async function shot(page: Page, path: string, name: string, after?: (p: Page) => Promise<void>) {
  const r = await page.goto(BASE + path, { waitUntil: "networkidle", timeout: 240000 });
  await page.waitForTimeout(800);
  if (after) await after(page);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  const err = await page.getByText(/Application error|permission denied|Unhandled Runtime Error/i).count();
  console.log(name, r?.status(), err ? "ERROR-TEXT" : "ok");
}
const openCard = async (p: Page) => { await p.getByTestId("account-card").click(); await p.waitForTimeout(300); };
if (lot === "A") {
  const anon = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const lp = await anon.newPage();
  await lp.goto(BASE + "/login", { waitUntil: "networkidle" });
  await lp.screenshot({ path: `${OUT}/01-connexion-logo-fr.png`, fullPage: true });
  console.log("01 ok");
  const sa = await session("super@demo.local", "fr");
  await shot(sa, "/", "02-superadmin-statistiques-fr", openCard);
  const firstCenter = await sa.locator("#dashboard-center option").nth(1).getAttribute("value");
  await shot(sa, `/?center=${firstCenter}`, "03-superadmin-filtre-centre-fr");
  await shot(sa, "/establishments", "04-creation-centre-mot-de-passe-fr");
  const saAr = await session("super@demo.local", "ar");
  await shot(saAr, "/", "05-superadmin-statistiques-ar", openCard);
  const ad = await session("admin@demo.local", "fr");
  await shot(ad, "/", "06-carte-directeur-fr", openCard);
  await shot(ad, "/pedagogy", "07-bareme-compact-fr");
  const adAr = await session("admin@demo.local", "ar");
  await shot(adAr, "/pedagogy", "08-bareme-compact-ar");
  const te = await session("teacher@demo.local", "ar");
  await shot(te, "/", "09-carte-professeur-ar", openCard);
}
if (lot === "B") {
  const ad = await session("admin@demo.local", "fr");
  await ad.goto(BASE + "/center?tab=config", { waitUntil: "networkidle" });
  // weekly rest: Sunday (default) + Friday
  const friday = ad.locator('input[name="rest_weekday"][value="5"]');
  if (!(await friday.isChecked())) await friday.check();
  await ad.locator('form:has(input[name="rest_weekday"]) button[type="submit"]').click();
  await ad.waitForLoadState("networkidle");
  if ((await ad.getByTestId("rest-dates").getByText("2026-11-18").count()) === 0) {
    await ad.locator('input[name="on_date"]').fill("2026-11-18");
    await ad.locator('input[name="label"][form="rest-date-form"]').fill("Fête de l'Indépendance");
    await ad.locator('#rest-date-form button[type="submit"]').click();
    await ad.waitForTimeout(3000);
  }
  const fees: [string, string, string][] = [["Standard", "عادي", "100"], ["Familial", "عائلي", "75"], ["Symbolique", "رمزي", "50"], ["Gratuit", "مجاني", "0"]];
  for (const [fr, ar, amount] of fees) {
    await ad.goto(BASE + "/center?tab=config", { waitUntil: "networkidle" });
    if ((await ad.locator(`input[value="${fr}"]`).count()) > 0) continue;
    await ad.locator('input[name="new_fee_fr"]').fill(fr);
    await ad.locator('input[name="new_fee_ar"]').fill(ar);
    await ad.locator('input[name="new_fee_amount"]').fill(amount);
    await ad.locator('#fee-form button[type="submit"]').click();
    await ad.waitForTimeout(3000);
  }
  await ad.goto(BASE + "/center?tab=config", { waitUntil: "networkidle" });
  const firstCircle = ad.getByTestId("circle-frequencies").locator("select").first();
  if ((await firstCircle.count()) > 0) await firstCircle.selectOption("3");
  const firstTeacher = ad.getByTestId("teacher-frequencies").locator("select").first();
  if ((await firstTeacher.count()) > 0) await firstTeacher.selectOption("2");
  await ad.locator('form:has(input[name="group_id"]) button[type="submit"]').click();
  await ad.waitForLoadState("networkidle");
  await shot(ad, "/center?tab=config", "01-config-centre-directeur-fr");
  // learner: pick the named fee "Familial"
  await ad.goto(BASE + "/learners", { waitUntil: "networkidle" });
  const learnerHref = await ad.locator('tr:has-text("adultes") a[href^="/learners/"]').first().getAttribute("href");
  const learnerPath = (learnerHref ?? "").split("?")[0];
  await ad.goto(BASE + learnerPath + "/edit", { waitUntil: "networkidle" });
  const tierSelect = ad.locator('select[name="fee_tier_id"]');
  if ((await tierSelect.count()) > 0) {
    await tierSelect.selectOption({ label: "Familial · 75 MAD" });
    await ad.screenshot({ path: `${OUT}/03-fiche-apprenant-choix-tarif-fr.png`, fullPage: true });
    console.log("03 ok");
    await ad.locator('form:has(select[name="fee_tier_id"]) button[type="submit"]').last().click();
    await ad.waitForURL((u) => !u.pathname.endsWith("/edit"));
  } else console.log("03 NO TIER SELECT");
  await shot(ad, learnerPath + "?tab=profil", "04-fiche-apprenant-mensualite-fr");
  // teacher presence
  await ad.goto(BASE + "/teachers", { waitUntil: "networkidle" });
  const presentBtn = ad.getByTestId("teacher-presence").locator('form:has(input[name="present"][value="true"]) button').first();
  if ((await presentBtn.count()) > 0) { await presentBtn.click(); await ad.waitForTimeout(3000); }
  const absentBtn = ad.getByTestId("teacher-presence").locator('form:has(input[name="present"][value="false"]) button').nth(1);
  if ((await absentBtn.count()) > 0) { await absentBtn.click(); await ad.waitForTimeout(3000); }
  await shot(ad, "/teachers", "05-presence-enseignants-fr");
  await shot(ad, "/follow", "06-a-reviser-menu-fr");
  const adAr = await session("admin@demo.local", "ar");
  await shot(adAr, "/center?tab=config", "02-config-centre-directeur-ar");
  await shot(adAr, "/teachers", "07-presence-enseignants-ar");
  const sa = await session("super@demo.local", "fr");
  await shot(sa, "/establishments?center=10000000-0000-4000-8000-000000000001&tab=settings", "08-superadmin-reglages-config-fr");
  const te = await session("teacher@demo.local", "ar");
  await shot(te, "/follow", "09-professeur-a-reviser-ar");
}
await browser.close();
