import { login, view, full, overflow, browser, BASE } from "./_v123lib.mjs";
for (const [w,h] of [[390,844],[360,740]]) {
  const p = await login("prf1@demo.local", { width: w, height: h });
  await p.goto(BASE + "/");
  await p.locator('[data-testid="account-card"]').click();
  await view(p, `avant-entete-sortir-${w}`);
  const box = await p.getByRole("button", { name: /Sortir|Déconnexion/ }).boundingBox();
  console.log(w, "sortir box", JSON.stringify(box));
  for (const path of ["/", "/learners", "/groups", "/sessions", "/follow"]) { await p.goto(BASE + path); await p.waitForLoadState("networkidle"); console.log(w, path, JSON.stringify(await overflow(p))); }
  await p.goto(BASE + "/sessions"); await full(p, `avant-seances-${w}`);
  await p.context().close();
}
await browser.close();
