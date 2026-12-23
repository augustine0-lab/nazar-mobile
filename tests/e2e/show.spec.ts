import { expect, test, type Browser, type Page } from "@playwright/test";

// The stage does real things in real pages, so a renamed class or a moved button breaks the show, not the site.
// These tests run it from the first step to the last and look for the places it could not find.

async function stage(browser: Browser, options: { locale?: string; route?: "full" | "short" } = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce", locale: options.locale ?? "ru-RU" });
  const page = await context.newPage();
  await page.goto("/demo");
  if (options.route === "short") await page.locator("input[name=route][value=short]").check();
  await page.locator(".demo-go").click();
  await page.waitForURL(/\/demo\/stage/);
  await expect(page.locator(".stage-cover h1")).toBeVisible();
  return page;
}
const next = (page: Page) => page.keyboard.press("PageDown");
const settled = (page: Page) => expect(page.locator(".stage")).toHaveAttribute("data-settled", "", { timeout: 20_000 });
const goto = async (page: Page, title: RegExp) => {
  await page.getByRole("button", { name: "Все шаги" }).click();
  await page.locator(".stage-steps button").filter({ hasText: title }).click();
  await settled(page);
};
const screen = (page: Page, i: number) => page.frameLocator(`.stage-step[data-active] .stage-screen >> nth=${i} >> iframe`);

/** How many goals worked today, as the mother's phone on the second screen says. */
const worked = async (page: Page) => Number((await screen(page, 1).locator(".card h2").first().innerText()).match(/\d+/)?.[0] ?? 0);

test("the whole day plays from the first step to the last, and each step finds its place", async ({ browser }) => {
  test.setTimeout(180_000);
  const page = await stage(browser, { locale: "kk-KZ" });
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  const forward = page.locator(".stage-next");
  let taps = 0;
  while (await forward.isEnabled()) {
    const label = await forward.locator("b").innerText();
    // The demo marks depend on the date, so the mother's number is compared with what it was, not with a fixed one.
    const marking = /Мұғалім екі «иә» қояды/.test(label);
    const before = marking ? await worked(page) : 0;
    await next(page);
    taps++;
    if (await forward.isEnabled()) await settled(page);
    if (await page.locator(".stage-note").count()) problems.push(label);
    if (marking) await expect.poll(() => worked(page)).toBe(before + 2);
    if (/Мирас заттарын салады/.test(label)) await expect(page.locator(".stage-push")).toContainText("Ертеңгі сөмке жиналды");
    if (/Ересектерге айту/.test(label)) await expect(screen(page, 1).getByText("Алия айтады")).toBeVisible();
  }
  expect(problems).toEqual([]);
  expect(taps).toBeGreaterThan(30);
  await expect(page.locator(".stage-cover.end .stage-qr svg")).toBeVisible();
  await page.context().close();
});

test("the phone leads the stage, shows the speech, and nobody can empty the school meanwhile", async ({ browser }) => {
  const page = await stage(browser);
  await page.getByRole("button", { name: "Пульт на телефоне" }).click();
  const url = await page.locator(".stage-url").innerText();
  const phone = await (await browser.newContext({ viewport: { width: 390, height: 780 }, locale: "ru-RU" })).newPage();
  await phone.goto(url.slice(url.indexOf("/")));
  await expect(page.getByText("Телефонов на связи: 1")).toBeVisible();
  await page.keyboard.press("Escape");

  await phone.getByRole("button", { name: /^Дальше/ }).click();
  await expect(page.locator(".stage-title")).toHaveText("Психолог начинает со слов самого ребёнка");
  await expect(phone.getByRole("heading", { level: 1 })).toHaveText("Психолог начинает со слов самого ребёнка");
  await expect(phone.locator(".remote-words")).toContainText("Nazar проверяет один приём за раз");
  // And back: the clicker at the laptop moves the text on the phone.
  await next(page);
  await expect(phone.locator(".remote-beats li[data-done]")).toHaveCount(1);
  await phone.getByRole("button", { name: "Назад" }).click();
  await expect(phone.locator(".remote-beats li[data-done]")).toHaveCount(0);

  const visitor = await (await browser.newContext({ locale: "ru-RU" })).newPage();
  await visitor.goto("/demo");
  await expect(visitor.getByText("Сейчас идёт показ.")).toBeVisible();
  await expect(visitor.locator(".demo-go")).toBeDisabled();
  await expect(visitor.getByRole("button", { name: /Вернуть демо-данные к началу/ })).toHaveCount(0);

  await page.close();
  // The server learns about the closed page a moment later.
  await expect(async () => {
    await visitor.reload();
    await expect(visitor.locator(".demo-go")).toBeEnabled({ timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await phone.context().close();
  await visitor.context().close();
});

test("a person of the stage stays inside its screen and does not change who is logged in", async ({ browser }) => {
  const page = await stage(browser, { route: "short" });
  // The visitor logs in as a parent in the same browser while the stage is open.
  const own = await page.context().newPage();
  await own.goto("/demo");
  await own.getByRole("button", { name: /erlan/ }).click();
  await own.waitForURL(/\/parent/);
  await next(page);
  await settled(page);
  await expect(screen(page, 0).getByRole("heading", { name: "Мирас Сейітов" })).toBeVisible();
  await expect(screen(page, 0).locator(".topbar")).toContainText("Айгүл Нұрғалиқызы");
  await expect(screen(page, 1).locator(".topbar")).toBeVisible();
  // A full reload inside a screen keeps its person.
  const frame = page.frames().find((f) => /\/teacher\/student/.test(f.url()))!;
  await frame.evaluate(() => location.assign("/teacher"));
  await expect(screen(page, 0).locator(".topbar")).toContainText("Айгүл Нұрғалиқызы");
  await own.reload();
  await expect(own.locator(".topbar")).toContainText("Ерлан");
  await page.context().close();
});

test("extra scenes run on request, a reload keeps the place, and clean data opens the step again", async ({ browser }) => {
  const page = await stage(browser);
  await goto(page, /Один экран, одно дело/);
  await page.getByRole("button", { name: "Открыть «Ещё»" }).click();
  await expect(screen(page, 0).locator(".now-more")).toHaveAttribute("open", "");

  await goto(page, /О плане для ребёнка/);
  await next(page);
  await settled(page);
  await next(page);
  await expect(screen(page, 1).getByText("Говорит Алия")).toBeVisible();
  await page.reload();
  await expect(page.locator(".stage-title")).toHaveText("О плане для ребёнка спрашивают самого ребёнка");

  await page.getByRole("button", { name: "Все шаги" }).click();
  await page.getByRole("button", { name: /Чистые данные/ }).click();
  await page.getByRole("button", { name: "Да, вернуть" }).click();
  await expect(screen(page, 1).getByText("Ребёнка ещё не спросили")).toBeVisible();
  await page.context().close();
});

// The show leaves marks and answers behind; the tests after this one expect the starting data.
test("the school is put back after the show", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: /Вернуть демо-данные к началу/ }).click();
  await page.getByRole("button", { name: /Нажмите ещё раз/ }).click();
  await expect(page.getByText("Демо-данные вернулись к началу")).toBeVisible();
  await expect(page.getByText("Данные чистые")).toBeVisible();
});
