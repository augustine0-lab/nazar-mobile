import { expect, test, type Browser, type Page } from "@playwright/test";

async function open(browser: Browser, login?: string, password = "demo1234"): Promise<Page> {
  const page = await (await browser.newContext({ locale: "ru-RU" })).newPage();
  if (!login) return page;
  await page.goto("/login");
  await page.locator("#login").fill(login);
  await page.locator("#password").fill(password);
  await page.locator("form button.primary[type=submit]").click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  return page;
}

test("the honest card: a «нет» without the support is not counted, and the psychologist sees the barriers", async ({ browser }) => {
  const teacher = await open(browser, "aigul");
  await teacher.getByRole("link", { name: /Мирас Сейітов/ }).click();
  await teacher.getByRole("button", { name: /5 урок/ }).click();
  const row = teacher.locator(".goal-row").first();
  await row.getByRole("button", { name: "Нет", exact: true }).click();
  await expect(row.getByText("Поддержка из плана была?")).toBeVisible();
  await row.getByRole("button", { name: "Не успели дать" }).click();
  await expect(row.getByText("Это «нет» не засчитано ребёнку")).toBeVisible();
  await row.getByRole("button", { name: "Длинная инструкция" }).click();
  await expect(row.getByRole("button", { name: "Длинная инструкция" })).toHaveAttribute("aria-pressed", "true");
  await teacher.waitForLoadState("networkidle");
  await teacher.reload();
  await teacher.getByRole("button", { name: /5 урок/ }).click();
  await expect(row.getByRole("button", { name: "Не успели дать" })).toHaveAttribute("aria-pressed", "true");

  const psych = await open(browser, "saule");
  await psych.getByRole("link", { name: /Мирас Сейітов/ }).click();
  await expect(psych.locator("#barriers")).toContainText("Чаще всего инструкция была длинной: 5 из 8");

  const parent = await open(browser, "gulnar");
  await expect(parent.getByText("Длинная инструкция")).toHaveCount(0);

  await row.getByRole("button", { name: "Нет", exact: true }).click();
  await expect(row.getByText("Поддержка из плана была?")).toHaveCount(0);
  await teacher.waitForLoadState("networkidle");
});

test("the support shelf: four people without a login take help, and the teacher is told to change the task", async ({ browser }) => {
  const teacher = await open(browser, "aigul");
  await teacher.goto("/teacher/shelf");
  await teacher.getByLabel("Сколько человек сегодня в классе").fill("12");
  await teacher.getByRole("button", { name: "Открыть полку" }).click();
  await expect(teacher.getByRole("img", { name: "QR-код полки" })).toBeVisible();
  const code = (await teacher.locator(".shelf-code").innerText()).trim();
  expect(code).toMatch(/^\d{6}$/);

  const outside: string[] = [];
  for (let i = 0; i < 4; i++) {
    const pupil = await open(browser);
    pupil.on("request", (r) => {
      if (new URL(r.url()).hostname !== "localhost") outside.push(r.url());
    });
    if (i === 0) {
      await pupil.goto("/shelf");
      await pupil.getByLabel(/Номер с доски/).fill(code);
      await pupil.getByRole("button", { name: "Открыть" }).click();
    } else await pupil.goto(`/shelf/${code}`);
    await pupil.getByRole("button", { name: "По шагам" }).click();
    await expect(pupil.getByText("Закрой ладонью всё")).toBeVisible();
    await pupil.waitForLoadState("networkidle");
    if (i === 1) await expect(teacher.locator(".shelf-grid li").first()).toContainText("меньше 3");
  }
  await expect(teacher.getByText("Дело не в детях. Измените задание для всех.")).toBeVisible();
  await expect(teacher.getByText("«По шагам» взяли 4 из 12.")).toBeVisible();
  expect(outside).toEqual([]);

  await teacher.getByRole("button", { name: /Новое задание/ }).click();
  await expect(teacher.getByText("Дело не в детях")).toHaveCount(0);
  await teacher.getByRole("button", { name: "Закрыть полку" }).click();
  await expect(teacher.getByRole("button", { name: "Открыть полку" })).toBeVisible();

  const late = await open(browser);
  await late.goto(`/shelf/${code}`);
  await expect(late.getByText("Полки с таким номером сейчас нет")).toBeVisible();
});

test("the crash test: red minutes are fixed one by one until none is left", async ({ browser }) => {
  const teacher = await open(browser, "aigul");
  await teacher.goto("/teacher/class");
  await teacher.getByRole("link", { name: "Краш-тест урока" }).click();
  await teacher.getByLabel("Действий в инструкции").nth(2).selectOption("4");
  await teacher.getByRole("button", { name: "Запустить краш-тест" }).click();
  await expect(teacher.getByRole("heading", { name: /Красных минут: \d+ из 42/ })).toBeVisible();
  await expect(teacher.getByText("в одной устной инструкции действий: 4")).toBeVisible();
  const fix = teacher.getByRole("button", { name: "Исправить" });
  for (let i = 0; i < 20 && (await fix.count()); i++) await fix.first().click();
  await expect(teacher.getByRole("heading", { name: "Красных минут нет" })).toBeVisible();
  await expect(teacher.getByText("из 42")).toHaveCount(0);
});

test("«Один экран, одно дело»: one thing at each part of the day, the rest behind «Ещё»", async ({ browser }) => {
  const kid = await open(browser, "aliya", "123456");
  await kid.goto("/student?now=morning");
  const card = kid.locator(".now-card");
  await expect(kid.getByRole("heading", { name: "Мой питомец" })).toBeHidden();
  await expect(card).toHaveAttribute("data-now", "mood");
  await card.getByRole("button", { name: /Грустно|Плохо/ }).first().click();
  // The answer to a hard morning stays until the child is ready to go on.
  await expect(card.getByText(/Спасибо/)).toBeVisible();
  await card.getByRole("button", { name: "Дальше" }).click();
  await expect(card).not.toHaveAttribute("data-now", "mood");
  await kid.getByText("Ещё", { exact: true }).click();
  await expect(kid.getByRole("heading", { name: "Домашка" })).toBeVisible();

  const miras = await open(browser, "miras", "123456");
  await miras.goto("/student?now=afternoon");
  await expect(miras.locator(".now-card")).toHaveAttribute("data-now", "homework");
  await miras.locator(".now-card").getByRole("link", { name: "Начать" }).click();
  await expect(miras).toHaveURL(/\/student\/homework\//);
});
