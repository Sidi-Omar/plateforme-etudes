import { chromium } from "@playwright/test";
export const BASE = process.env.BASE || "http://127.0.0.1:3462";
export const OUT = "/workspace/plateforme/captures-1.2.3";
export const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
export async function login(email, { width = 390, height = 844, locale = "fr", desktop = false } = {}) {
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1366, height: 860 } } : { viewport: { width, height }, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: "platform_locale", value: locale, url: BASE }]);
  const p = await ctx.newPage();
  p.setDefaultTimeout(90000);
  await p.goto(BASE + "/login");
  const f = p.locator('form:has(input[name="password"])');
  await f.locator('input[name="email"]').fill(email);
  await f.locator('input[name="password"]').fill(process.env.DEMO_PW);
  await f.locator('button[type="submit"]').click();
  await p.waitForURL((u) => !u.pathname.endsWith("/login"));
  return p;
}
export async function full(p, name) {
  await p.waitForLoadState("networkidle");
  await p.waitForTimeout(400);
  await p.evaluate(() => { const st = document.createElement("style"); st.id = "cap-full"; st.textContent = ".app-viewport{height:auto!important}.app-scroll{overflow:visible!important}"; document.head.appendChild(st); });
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  await p.evaluate(() => { document.getElementById("cap-full")?.remove(); window.scrollTo(0, 0); });
  console.log("SHOT", name, p.url());
}
export async function view(p, name) {
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  console.log("SHOT", name, p.url());
}
/** Elements whose right/left edge leaves the viewport. */
export async function overflow(p) {
  return p.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (getComputedStyle(el).visibility === "hidden") continue;
      // skip elements inside horizontally scrollable containers
      let a = el.parentElement, clipped = false;
      while (a) { const s = getComputedStyle(a); if (["auto","scroll","hidden"].includes(s.overflowX) && a.scrollWidth > a.clientWidth + 1) { clipped = true; break; } a = a.parentElement; }
      if (clipped) continue;
      if (r.right > w + 1 || r.left < -1) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0,50)} [${Math.round(r.left)},${Math.round(r.right)}] "${(el.innerText||"").slice(0,30).replace(/\s+/g," ")}"`);
    }
    return { w, docW: document.documentElement.scrollWidth, out: out.slice(0, 15) };
  });
}
