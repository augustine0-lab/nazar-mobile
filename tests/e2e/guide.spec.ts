import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, name: string) {
  await page.goto("/login");
  await page.locator("#login").fill(name);
  await page.locator("#password").fill("demo1234");
  await page.locator("form button.primary[type=submit]").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test("techniques open on what the marks name, and a support is switched on for the whole class", async ({ page }) => {
  await login(page, "aigul");
  await page.goto("/techniques");
  await expect(page.locator(".gd-lesson h2")).toHaveText("Не начинает работу");
  await expect(page.locator(".gd-sits [aria-current]")).toContainText("в отметках: 4");

  await page.getByRole("link", { name: /Не может усидеть/ }).click();
  await expect(page.locator(".gd-lesson h2")).toHaveText("Не может усидеть");
  const first = page.locator(".gd-tech").first();
  await expect(first).toHaveAttribute("open", "");
  await expect(first).toContainText("проверяем: Алия");
  const support = first.locator(".gd-act button");
  const press = async (on: boolean) => {
    const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
    await support.click();
    await saved;
    await expect(support).toHaveText(on ? /Есть у всего класса/ : /Сделать для всего класса/);
    await expect(support).toBeEnabled();
  };
  // The files share one school: another test may have switched it on already.
  if ((await support.getAttribute("aria-pressed")) === "true") await press(false);
  await press(true);
  await page.goto("/teacher/class");
  await expect(page.getByRole("button", { name: /Движение для всех/ })).toHaveAttribute("aria-pressed", "true");
});

test("the psychologist goes from a technique to a trial with it already chosen", async ({ page }) => {
  await login(page, "saule");
  // One trial at a time: finish the one another test may have started with Miras.
  await page.getByRole("link", { name: /Мирас/ }).first().click();
  const card = page.locator("#trial");
  await expect(card).toBeVisible();
  if (await card.getByText("Завершить или продлить").count()) {
    await card.getByText("Завершить или продлить").click();
    await card.getByLabel("Не подошло: отказываемся").check();
    await card.getByRole("button", { name: "Завершить проверку" }).click();
    await expect(card.getByRole("button", { name: "Начать проверку" })).toBeVisible();
  }

  await page.goto("/techniques?s=noise");
  const seat = page.locator(".gd-tech").first();
  await expect(seat).toContainText("Сейчас проверка уже идёт: Алия");
  await seat.getByRole("link", { name: "Мирас" }).click();
  await expect(page).toHaveURL(/\/psych\/student\/.+#trial$/);
  await expect(page.locator('select[name="techniqueId"] option:checked')).toHaveText("Место в классе");
});

test("help answers by role, finds a word with another ending and leads to the page", async ({ page }) => {
  await login(page, "gulnar");
  await page.goto("/help");
  await expect(page.getByText("Как отметить урок?")).toHaveCount(0);
  await page.getByRole("searchbox").fill("сон");
  await expect(page.locator(".hp-list details")).toHaveCount(1);
  await expect(page.getByText(/9–12 часов/)).toBeVisible();
  await page.getByRole("searchbox").fill("абракадабра");
  await expect(page.getByText(/Ничего не нашлось/)).toBeVisible();
  await page.getByRole("searchbox").fill("");
  await page.getByText("Какие награды работают лучше?").click();
  await page.locator(".hp-list details[open]").getByRole("link", { name: /Награды/ }).click();
  await expect(page).toHaveURL(/\/parent\/rewards$/);
});
