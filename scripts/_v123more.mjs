import { login, view, full, overflow, browser, BASE } from "./_v123lib.mjs";
const log = (...a) => console.log("CHECK", ...a);
const ov = async (p, label) => { await p.waitForLoadState("networkidle"); const o = await overflow(p); log("overflow", label, o.w, o.docW, o.out.join(" | ") || "none"); };
// teacher phone: past session synthesis + other teacher pages
for (const W of [390, 360]) {
  const p = await login("prf1@demo.local", { width: W, height: W === 390 ? 844 : 740 });
  await p.goto(BASE + "/sessions"); await p.waitForLoadState("networkidle");
  const href = await p.locator('a[href*="view=synthese"][href*="2026-11-18"]').first().getAttribute("href");
  await p.goto(BASE + href); await ov(p, "synth past " + W);
  log("counters", (await p.locator('[data-testid="synth-counters"]').innerText()).replace(/\s+/g, " "));
  log("revised rows", (await p.locator('[data-testid="synth-revised"]').innerText()).replace(/\s+/g, " ").slice(0, 300));
  if (W === 390) {
    await full(p, "synthese-seance-passee-fr-deplie-390");
    await p.locator('[data-testid="synth-toggle-present"]').click(); await p.locator('[data-testid="synth-toggle-memorized"]').click();
    await full(p, "synthese-seance-passee-fr-partiellement-plie-390");
    await p.context().addCookies([{ name: "platform_locale", value: "ar", url: BASE }]);
    await p.reload(); await full(p, "synthese-seance-passee-ar-deplie-390");
    await p.context().addCookies([{ name: "platform_locale", value: "fr", url: BASE }]);
  }
  await p.goto(BASE + "/groups"); await p.waitForLoadState("networkidle");
  const g = await p.locator('a[href^="/groups/"]').first().getAttribute("href");
  await p.goto(BASE + g); await ov(p, "group detail " + W);
  const sl = p.locator('a[href*="view=synthese"]'); log("group page session links -> synthese", await sl.count());
  await p.goto(BASE + "/learners"); await p.waitForLoadState("networkidle");
  const l = await p.locator('a[href^="/learners/"]').first().getAttribute("href").catch(() => null);
  if (l) { await p.goto(BASE + l); await ov(p, "learner detail " + W); }
  await p.goto(BASE + "/account"); await ov(p, "account " + W);
  await p.goto(BASE + "/sessions/learner?group=c1000000-0000-4000-8000-000000000020&date=2026-11-23&learner=c1000000-0000-4000-8000-000000000031&recite=1"); await ov(p, "recitation " + W);
  await p.context().close();
}
// director phone + desktop
{
  const p = await login("admin@demo.local", { width: 390, height: 844 });
  for (const path of ["/", "/learners", "/groups", "/sessions", "/teachers", "/payments", "/center"]) { await p.goto(BASE + path); await ov(p, "director " + path); }
  await p.goto(BASE + "/"); await full(p, "direction-accueil-cartes-390");
  await p.locator('[data-testid="account-card"]').click();
  const b = await p.locator('[data-testid="account-menu"] button[type="submit"]').boundingBox(); log("director sortir", Math.round(b.x), Math.round(b.x + b.width));
  await p.goto(BASE + "/sessions"); await p.waitForLoadState("networkidle");
  const href = await p.locator('a[href*="view=synthese"]').first().getAttribute("href");
  await p.goto(BASE + href); await ov(p, "director synth"); await full(p, "direction-synthese-390");
  await p.context().close();
}
for (const who of ["admin@demo.local", "prf1@demo.local"]) {
  const p = await login(who, { desktop: true });
  await p.goto(BASE + "/"); await p.waitForLoadState("networkidle"); await view(p, `bureau-accueil-${who.split("@")[0]}`);
  await p.locator('[data-testid="account-card"]').click();
  const b = await p.locator('[data-testid="account-menu"] button[type="submit"]').boundingBox(); log("desktop sortir", who, Math.round(b.x), Math.round(b.x + b.width), "<= 1366");
  await view(p, `bureau-sortir-${who.split("@")[0]}`);
  await p.goto(BASE + "/sessions"); await p.waitForLoadState("networkidle"); await view(p, `bureau-seances-${who.split("@")[0]}`);
  const href = await p.locator('a[href*="view=synthese"]').first().getAttribute("href");
  await p.goto(BASE + href); await p.waitForLoadState("networkidle"); await view(p, `bureau-synthese-${who.split("@")[0]}`);
  await p.context().close();
}
await browser.close();
