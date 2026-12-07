import { expect, test, type Page } from "@playwright/test";

const BOYS = "/groups/50000000-0000-4000-8000-000000000001";

async function login(page: Page, email: string) {
  await page.goto("/login");
  const demo = page.getByRole("button", { name: email });
  if (await demo.count()) {
    await demo.click();
  } else {
    await page.locator('input[name="email"]').fill(email);
    await page.locator('input[name="password"]').fill("Demo-Access-2026");
  }
  await page.getByRole("button", { name: "دخول" }).click();
  await page.waitForURL((url) => !url.pathname.endsWith("/login"));
}

async function logout(page: Page) {
  await page.getByTestId("account-card").click();
  await page.getByTestId("account-menu").getByRole("button", { name: "خروج" }).click();
  await page.waitForURL(/\/login$/);
}

// 1.5.8: the language switch lives in the account menu, no longer in the header.
async function switchToFrench(page: Page) {
  await page.getByTestId("account-card").click();
  await page.getByTestId("account-language").getByRole("button", { name: "FR" }).click();
  await page.waitForLoadState("networkidle");
}

async function openScreen(page: Page, path: string, text: string) {
  const response = await page.goto(path);
  expect(response?.status() ?? 0).toBeLessThan(400);
  await expect(page.getByText("Application error")).toHaveCount(0);
  await expect(page.getByText(/permission denied/i)).toHaveCount(0);
  await expect(page.getByText(text).first()).toBeVisible();
}

test.describe.configure({ mode: "serial" });

test("arabic screens load for the center admin, the teacher, and the super-admin", async ({ page }) => {
  await login(page, "admin@demo.local");
  await openScreen(page, "/", "لوحة المتابعة");
  await openScreen(page, "/learners", "المتعلمون");
  await openScreen(page, "/groups", "الحلقات");
  await openScreen(page, BOYS, "حلقة الفجر");
  await openScreen(page, "/sessions", "حصة الحلقة");
  await openScreen(page, "/teachers", "0600000102");
  await expect(page.getByText("0600000103")).toBeVisible();
  await openScreen(page, "/payments", "الأداءات");
  await openScreen(page, "/audit", "سجل العمليات");
  await openScreen(page, "/more", "المزيد");
  await logout(page);

  await login(page, "teacher@demo.local");
  await openScreen(page, "/", "لوحة المتابعة");
  await openScreen(page, "/learners", "المتعلمون");
  await openScreen(page, "/groups", "الحلقات");
  await openScreen(page, BOYS, "حلقة الفجر");
  await expect(page.getByText("0600000102")).toHaveCount(0);
  await expect(page.getByText("0600000103")).toHaveCount(0);
  await openScreen(page, "/sessions", "حصة الحلقة");
  await logout(page);

  await login(page, "super@demo.local");
  await openScreen(page, "/", "منصة المؤسسات");
  await openScreen(page, "/learners", "المتعلمون");
  await openScreen(page, "/establishments", "المؤسسات");
  await openScreen(page, "/settings", "اسم المنصة");
  await openScreen(page, "/audit", "سجل العمليات");
  await logout(page);
});

test("forbidden addresses redirect", async ({ page }) => {
  await login(page, "teacher@demo.local");
  for (const path of ["/teachers", "/payments", "/audit", "/settings", "/establishments", "/pedagogy"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "لوحة المتابعة" })).toBeVisible();
  }
  await page.goto("/learners/new");
  await expect(page.getByRole("heading", { name: "متعلم جديد" })).toBeVisible();
  await page.goto("/groups/new");
  await expect(page.getByRole("heading", { name: "حلقة جديدة" })).toBeVisible();
  await page.goto("/payments/new");
  await expect(page).toHaveURL(/\/$/);
  await logout(page);

  await login(page, "admin@demo.local");
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/establishments");
  await expect(page).toHaveURL(/\/$/);
  await logout(page);
});

test("a center admin can invite a teacher, and that teacher can sign in", async ({ page }) => {
  const stamp = Date.now();
  const email = `prof-${stamp}@demo.local`;
  const phone = `06${String(stamp).slice(-8)}`;
  const nameAr = `أستاذ ${stamp}`;
  await login(page, "admin@demo.local");
  await page.goto("/teachers");
  await page.locator('input[name="full_name_ar"]').fill(nameAr);
  await page.locator('input[name="full_name"]').fill(`Prof ${stamp}`);
  await page.locator('input[name="phone"]').fill(phone);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill("Demo-Access-2026");
  await page.getByRole("button", { name: "أستاذ جديد" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: nameAr }).getByText(phone)).toBeVisible();
  await logout(page);

  await login(page, email);
  await expect(page.getByRole("heading", { name: "لوحة المتابعة" })).toBeVisible();
  await logout(page);
});

test("the super-admin can create a center and its director", async ({ page }) => {
  const stamp = Date.now();
  const email = `director-${stamp}@demo.local`;
  await login(page, "super@demo.local");
  await page.goto("/establishments");
  await page.locator('input[name="name"]').fill(`Centre ${stamp}`);
  await page.locator('input[name="admin_name"]').fill(`Directeur ${stamp}`);
  await page.locator('input[name="admin_email"]').fill(email);
  await page.locator('input[name="admin_password"]').fill("Demo-Access-2026");
  await page.getByRole("button", { name: "إضافة" }).click();
  await expect(page.getByText("تم إنشاء المؤسسة")).toBeVisible();
  await logout(page);

  await login(page, email);
  await expect(page.getByRole("heading", { name: "لوحة المتابعة" })).toBeVisible();
  await page.goto("/teachers");
  await expect(page.getByRole("heading", { name: "الأساتذة" })).toBeVisible();
  await logout(page);
});

test("a center admin adds a learner to a group", async ({ page }) => {
  const stamp = Date.now();
  const nameAr = `متعلم ${stamp}`;
  await login(page, "admin@demo.local");
  await page.goto("/learners/new");
  await page.getByRole("button", { name: "راشد" }).click();
  await page.locator('input[name="birth_date"]').fill("2015-03-01");
  await expect(page.getByText("أقل من 18 سنة")).toBeVisible();
  await page.locator('input[name="birth_date"]').fill("1995-04-01");
  await expect(page.getByText("أقل من 18 سنة")).toHaveCount(0);
  await page.locator('input[name="full_name_ar"]').fill(nameAr);
  await page.locator('input[name="full_name"]').fill(`Learner ${stamp}`);
  await page.locator('input[name="phone"]').fill("0612340099");
  await page.getByRole("button", { name: "حفظ" }).click();
  await page.waitForURL(/\/learners\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: nameAr })).toBeVisible();

  await page.goto(BOYS);
  await page.locator('select[name="learner_id"]').selectOption({ label: nameAr });
  await page.getByRole("button", { name: "إضافة إلى الحلقة" }).click();
  await expect(page.getByRole("link", { name: nameAr })).toBeVisible();
  await logout(page);
});

test("a center admin logs hizb 36 by its Warsh name", async ({ page }) => {
  await login(page, "admin@demo.local");
  await openScreen(page, "/learners/40000000-0000-4000-8000-000000000001", "تقدم الحفظ");
  await expect(page.getByText(/أثمان/).first()).toBeVisible();
  await openScreen(page, "/more", "الرواية");
  await expect(page.locator("#riwayah")).toHaveValue("warsh");

  await page.goto("/sessions?group=50000000-0000-4000-8000-000000000001&date=2026-10-21");
  const card = page.locator("article").filter({ hasText: "يوسف بنعلي" });
  await card.getByRole("button", { name: "حاضر" }).click();
  const notRecited = card.getByRole("button", { name: "لم يسمّع" });
  if (await notRecited.count()) await notRecited.click();
  await card.locator("select[name^='hizb_']").selectOption("36");
  await card.locator("select[name^='local_start_']").selectOption("1");
  await expect(card.getByTestId("portion-name")).toContainText("يَٰٓأَيُّهَا");
  await expect(card.getByTestId("portion-name")).toContainText("اَ۬لذِينَ");
  await card.getByRole("button", { name: "ممتاز" }).click();
  await page.getByRole("button", { name: "حفظ الحضور والتسميع" }).click();
  await expect(page).toHaveURL(/saved=1/);
  await expect(page.getByText("error=")).toHaveCount(0);
  await expect(card.getByTestId("portion-name")).toContainText("يَٰٓأَيُّهَا");

  await switchToFrench(page);
  await expect(page.getByRole("heading", { name: "Séance" })).toBeVisible();
  const french = page.locator("article").filter({ hasText: "Youssef Benali" });
  await expect(french.getByTestId("portion-name")).toContainText("يَٰٓأَيُّهَا");
});

test("french screens load after switching language", async ({ page }) => {
  await login(page, "admin@demo.local");
  await switchToFrench(page);
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
  await openScreen(page, "/learners", "Apprenants");
  await openScreen(page, "/groups", "Groupes");
  await openScreen(page, "/sessions", "Séance");
  await openScreen(page, "/teachers", "Enseignants");
  await expect(page.getByText("0600000102")).toBeVisible();
  await openScreen(page, "/payments", "Paiements");
  await page.goto("/learners/new");
  await page.getByRole("button", { name: "Adulte" }).click();
  await page.locator('input[name="birth_date"]').fill("2015-03-01");
  await expect(page.getByText("Moins de 18 ans")).toBeVisible();
});
