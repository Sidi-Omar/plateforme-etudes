import { login, full, browser, BASE } from "./_v123lib.mjs";
const p = await login("prf1@demo.local", { width: 390, height: 844 });
await p.goto(BASE + "/sessions?group=c1000000-0000-4000-8000-000000000020&date=2026-11-23"); await p.waitForLoadState("networkidle");
const ids = await p.locator('[data-testid="session-roster"] > li').evaluateAll((lis) => lis.map((li) => [li.querySelector('[data-testid="roster-learner"] span')?.textContent, li.querySelector('input[name="learner_id"]')?.value]));
console.log(JSON.stringify(ids));
for (const [name, id] of ids.filter(([n]) => /Salma|Yassine/.test(n))) {
  for (const [kind, parts, hizb] of [["Révision", [1, 2, 3, 4], 2], ["Révision", [1, 2, 3, 4], 3], ["Nouveau", [1], 6]]) {
    await p.goto(`${BASE}/sessions/learner?group=c1000000-0000-4000-8000-000000000020&date=2026-11-23&learner=${id}&hizb=${hizb}`); await p.waitForLoadState("networkidle");
    await p.locator('[data-testid="hizb-entry"] button', { hasText: kind }).first().click();
    await p.locator('[data-testid="cut-choice"] button', { hasText: "1/4" }).click();
    for (const n of parts) await p.locator(`[data-testid="slice-${n}"]`).dispatchEvent("click");
    await p.locator('[data-testid="hizb-entry"] button[type="submit"]').click();
    for (let i = 0; i < 30 && !/saved=1|error/.test(p.url()); i++) await p.waitForTimeout(500);
    console.log(name, kind, hizb, p.url().split("&").slice(-1)[0]);
  }
}
await p.goto(BASE + "/sessions?group=c1000000-0000-4000-8000-000000000020&date=2026-11-23&view=synthese"); await p.waitForLoadState("networkidle");
console.log((await p.locator('[data-testid="synth-revised"]').innerText()).replace(/\s+/g, " "));
await full(p, "synthese-avec-revision-fr-390");
await browser.close();
