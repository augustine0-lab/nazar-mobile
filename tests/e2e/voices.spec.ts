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

test("the class portrait: five phones answer, the screen shows only counts, and the crash test uses them", async ({ browser }) => {
  const teacher = await open(browser, "aigul");
  await teacher.getByRole("link", { name: "Портрет класса" }).click();
  await teacher.getByRole("button", { name: /Собрать/ }).click();
  const code = (await teacher.locator(".shelf-code").innerText()).trim();
  expect(code).toMatch(/^\d{6}$/);

  const outside: string[] = [];
  // Every question is split three to two, so the set of the most frequent answers belongs to nobody.
  for (const [i, answers] of ["aaabbb", "bbbaaa", "aabbaa", "abaaab", "baaaba"].entries()) {
    const phone = await open(browser);
    phone.on("request", (r) => {
      if (new URL(r.url()).hostname !== "localhost") outside.push(r.url());
    });
    if (i === 0) {
      await phone.goto("/me");
      await phone.getByLabel(/Номер с доски/).fill(code);
      await phone.getByRole("button", { name: "Открыть" }).click();
    } else await phone.goto(`/me/${code}`);
    for (const [q, side] of [...answers].entries()) {
      await expect(phone.getByText(`${q + 1} из 6`)).toBeVisible();
      await phone.locator(".por-pick button").nth(side === "a" ? 0 : 1).click();
    }
    await expect(phone.getByText("Готово, теперь смотри на экран")).toBeVisible();
    if (i === 1) {
      await expect(teacher.locator(".por-count b")).toHaveText("2");
      await teacher.getByRole("button", { name: "Показать портрет" }).click();
      await expect(teacher.getByText("Нужно хотя бы 5 ответов")).toBeVisible();
    }
  }
  await teacher.getByRole("button", { name: "Показать портрет" }).click();
  await expect(teacher.getByRole("heading", { name: "«Среднего ученика» здесь нет" })).toBeVisible();
  await expect(teacher.getByText("Ответили: 5. Разных наборов ответов: 5.")).toBeVisible();
  await expect(teacher.locator(".por-rows li").first()).toContainText("почти все");
  expect(outside).toEqual([]);

  await teacher.getByRole("link", { name: "Проверить урок глазами этого класса" }).click();
  await teacher.getByRole("button", { name: "Запустить краш-тест" }).click();
  await expect(teacher.locator(".crash-list")).toBeVisible();

  const late = await open(browser);
  await late.goto(`/me/${code}`);
  await expect(late.getByText("Портрета с таким номером сейчас нет")).toBeVisible();
});

test("the child's word: a new plan asks the child, and the parent and the psychologist hear the answer", async ({ browser }) => {
  const parent = await open(browser, "erlan");
  await parent.goto("/parent/plan");
  await expect(parent.getByText("Ребёнка ещё не спросили")).toBeVisible();

  const kid = await open(browser, "aliya", "123456");
  await kid.goto("/student?now=afternoon");
  await expect(kid.locator(".now-card")).toHaveAttribute("data-now", "plan");
  await kid.getByRole("link", { name: "Посмотреть" }).click();
  await kid.getByRole("button", { name: "Хочу по-другому" }).click();
  await expect(kid.getByText("Цель 2 из 3")).toBeVisible();
  await kid.getByRole("button", { name: "Подходит" }).click();
  await expect(kid.getByText("А взрослые обещают:")).toBeVisible();
  await kid.getByRole("button", { name: "Подходит" }).click();
  await kid.getByRole("button", { name: "Дают подвигаться" }).click();
  await kid.getByRole("button", { name: "Сказать взрослым" }).click();
  await expect(kid.getByRole("heading", { name: "Взрослые это увидят" })).toBeVisible();
  await kid.goto("/student?now=afternoon");
  await expect(kid.locator(".now-card")).not.toHaveAttribute("data-now", "plan");

  await parent.reload();
  await expect(parent.locator("#voice")).toContainText("Говорит Алия");
  await expect(parent.locator("#voice")).toContainText("Дают подвигаться");
  await expect(parent.getByText("Не все цели подходят")).toBeVisible();

  const psych = await open(browser, "saule");
  await psych.getByRole("link", { name: /Алия/ }).click();
  await expect(psych.locator("#voice")).toContainText("Хочу по-другому");
  // «Кому нужна эта цель?»: the wording about sitting still is replaced, with a promise of the adults next to it.
  const hint = psych.locator(".goal-check").first();
  await expect(hint).toContainText("Сидеть не значит учиться");
  const before = await psych.locator(".goal-check").count();
  await hint.getByRole("button", { name: "Заменить" }).click();
  await expect(psych.locator("#goal-0-adult")).toHaveValue("Доводит задание до конца, сидя или стоя");
  await expect(psych.locator("#goal-0-promise")).toHaveValue(/Разрешим работать стоя/);
  await expect(psych.locator(".goal-check")).toHaveCount(before - 1);
});

test("home screens start with the adults' promises and with what worked", async ({ browser }) => {
  const teacher = await open(browser, "aigul");
  await expect(teacher.locator(".promises")).toContainText("Говорим по одному шагу");
  await expect(teacher.locator("main")).not.toContainText("%");
  const parent = await open(browser, "gulnar");
  await expect(parent.getByText("Спросите вечером")).toBeVisible();
  await expect(parent.locator(".card .big", { hasText: "%" })).toHaveCount(0);
});
