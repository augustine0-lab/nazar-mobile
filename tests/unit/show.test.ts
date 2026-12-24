import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { openDb, type DB } from "@/db";
import * as s from "@/db/schema";
import { resetDemo, seed } from "@/db/seed";
import * as S from "@/lib/services";
import { demoFresh } from "@/lib/show/fresh";
import { ShowHub, STAGE_SILENCE_MS, type ShowMessage } from "@/lib/show/hub";
import { ROUTES, STEPS, routeSteps, type Text } from "@/lib/show/scenario";
import { apply, newShow, plannedBefore, readState, type ShowState } from "@/lib/show/state";
import { isView } from "@/lib/show/view";

let db: DB;
beforeEach(() => {
  db = openDb(":memory:");
  migrate(db, { migrationsFolder: "./drizzle" });
  seed(db, S.today());
});

describe("the script of the show", () => {
  const texts = STEPS.flatMap((st): Text[] => [
    st.title,
    st.say,
    ...(st.tip ? [st.tip] : []),
    ...(st.brief?.say ? [st.brief.say] : []),
    ...(st.brief?.tip ? [st.brief.tip] : []),
    ...st.screens.map((x) => x.who),
    ...[...st.beats, ...st.extras].flatMap((b) => [b.label, ...b.acts.flatMap((a) => (a.do === "type" ? [a.text] : []))]),
  ]);

  it("has every text in both languages, and the Kazakh one is not a copy", () => {
    for (const [ru, kk] of texts) {
      expect(ru.trim(), kk).toBeTruthy();
      expect(kk.trim(), ru).toBeTruthy();
    }
    for (const st of STEPS) expect(st.say[0], st.id).not.toBe(st.say[1]);
  });

  it("uses the term ЗТГС in Kazakh, never СДВГ", () => {
    for (const [, kk] of texts) expect(kk).not.toContain("СДВГ");
  });

  it("opens screens only for people who are in the demo school", () => {
    const logins = new Set(db.select().from(s.users).all().map((u) => u.login));
    for (const st of STEPS)
      for (const x of st.screens) {
        if (x.as) expect(logins, st.id).toContain(x.as);
        for (const [, key] of x.to.matchAll(/\{(\w+)\}/g)) if (key !== "shelf" && key !== "reading") expect(logins, st.id).toContain(key);
      }
  });

  it("does each beat on a screen that the step has, and every step is known once", () => {
    for (const st of STEPS) {
      expect(st.screens.length > 0, st.id).toBe(st.kind === "screens");
      for (const b of [...st.beats, ...st.extras]) expect(st.screens[b.screen ?? 0], `${st.id}/${b.id}`).toBeDefined();
    }
    for (const ids of Object.values(ROUTES)) {
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(STEPS.some((x) => x.id === id), id).toBe(true);
    }
  });
});

describe("the state of the show", () => {
  const start = newShow("full", 25);
  const go = (st: ShowState, n: number) => Array.from({ length: n }).reduce<ShowState>((x) => apply(x, { cmd: "forward" }, 1000), st);

  it("does the beats of a step first and only then moves on; the last step stays", () => {
    const steps = routeSteps("full");
    const taps = steps.reduce((n, x) => n + x.beats.length, 0) + steps.length - 1;
    const end = go(start, taps);
    expect(end).toMatchObject({ step: steps.length - 1, beat: 0 });
    expect(go(end, 3).step).toBe(steps.length - 1);
  });

  it("starts the clock when the title is left, and going back does not restart it", () => {
    expect(start.startedAt).toBeNull();
    const one = apply(start, { cmd: "forward" }, 5000);
    expect(one.startedAt).toBe(5000);
    expect(apply(one, { cmd: "back" }, 9000)).toMatchObject({ step: 0, startedAt: 5000 });
  });

  it("goes back to the start of the step first, with its screens opened again", () => {
    const st = go(start, 3);
    expect(st).toMatchObject({ step: 1, beat: 2 });
    const back = apply(st, { cmd: "back" }, 0);
    expect(back).toMatchObject({ step: 1, beat: 0, run: st.run + 1 });
    expect(apply(back, { cmd: "back" }, 0).step).toBe(0);
  });

  it("refuses a step or an extra that is not there", () => {
    expect(apply(start, { cmd: "goto", step: 99 }, 0)).toBe(start);
    expect(apply(start, { cmd: "goto", step: -1 }, 0)).toBe(start);
    expect(apply(start, { cmd: "extra", id: "nope" }, 0)).toBe(start);
  });

  it("the same extra can be asked for twice", () => {
    const board = apply(start, { cmd: "goto", step: 4 }, 0);
    const once = apply(board, { cmd: "extra", id: "tree" }, 0);
    expect(apply(once, { cmd: "extra", id: "tree" }, 0).extra?.n).toBe(once.extra!.n + 1);
  });

  it("reads back what it wrote and refuses anything broken", () => {
    const st = go(start, 6);
    expect(readState(JSON.parse(JSON.stringify(st)))).toEqual(st);
    for (const bad of [null, 1, "x", {}, { ...st, route: "toString" }, { ...st, step: 400 }, { ...st, people: 0 }]) expect(readState(bad)).toBeNull();
    expect(readState({ ...st, beat: 50 })?.beat).toBe(0);
  });

  it("the plan of the whole day fits in 15 minutes", () => {
    expect(plannedBefore("full", STEPS.length)).toBeLessThanOrEqual(15 * 60);
  });

  it("the short route leaves most of a ten-minute defence to the slides, and its words mark every press", () => {
    const steps = routeSteps("short");
    expect(plannedBefore("short", steps.length)).toBeLessThanOrEqual(4 * 60);
    for (const st of steps.filter((x) => x.brief)) {
      expect(st.say, st.id).toBe(st.brief!.say);
      expect(st.say[0].split("[Дальше]").length - 1, st.id).toBe(st.beats.length);
      expect(st.say[1].split("[Әрі қарай]").length - 1, st.id).toBe(st.beats.length);
    }
    expect(routeSteps("full").every((st) => st === STEPS.find((x) => x.id === st.id))).toBe(true);
  });
});

describe("the hub", () => {
  it("keeps the stage and the phones on one state", () => {
    const hub = new ShowHub(() => 0);
    hub.create("aaaaaaaaaa", newShow("short", 25));
    const got: Record<string, ShowMessage[]> = { stage: [], phone: [] };
    hub.connect("aaaaaaaaaa", "1", { role: "stage", send: (m) => got.stage.push(m) });
    hub.connect("aaaaaaaaaa", "2", { role: "remote", send: (m) => got.phone.push(m) });
    expect(got.stage.at(-1)).toMatchObject({ type: "state", remotes: 1 });
    hub.set("aaaaaaaaaa", apply(hub.state("aaaaaaaaaa")!, { cmd: "forward" }, 0));
    for (const list of Object.values(got)) expect(list.at(-1)).toMatchObject({ type: "state", state: { step: 1 } });
    // A saved mark is news for the stage only.
    hub.changed("aigul");
    expect(got.stage.at(-1)).toEqual({ type: "data", by: "aigul" });
    expect(got.phone.at(-1)?.type).toBe("state");
  });

  it("a show is live only while its stage is there", () => {
    let now = 0;
    const hub = new ShowHub(() => now);
    hub.create("aaaaaaaaaa", newShow("full", 25));
    expect(hub.live()).toBeNull();
    hub.connect("aaaaaaaaaa", "1", { role: "stage", send: () => undefined });
    expect(hub.live()).toBe("aaaaaaaaaa");
    now = STAGE_SILENCE_MS + 1;
    expect(hub.live()).toBeNull();
    hub.beat("aaaaaaaaaa");
    expect(hub.live()).toBe("aaaaaaaaaa");
    hub.disconnect("aaaaaaaaaa", "1");
    expect(hub.live()).toBeNull();
  });

  it("does not know a show after a restart, so the stage has to bring it back", () => {
    expect(new ShowHub().connect("aaaaaaaaaa", "1", { role: "stage", send: () => undefined })).toBe(false);
  });
});

describe("before the show", () => {
  it("knows whether someone has already changed the demo school", async () => {
    expect(await demoFresh(db)).toBe(true);
    const gulnar = db.select().from(s.users).where(eq(s.users.login, "gulnar")).get()!;
    const child = db.select().from(s.guardianships).where(eq(s.guardianships.parentId, gulnar.id)).get()!;
    await S.revokeConsent(db, { id: gulnar.id, role: gulnar.role, schoolId: gulnar.schoolId }, child.studentId);
    expect(await demoFresh(db)).toBe(false);
    resetDemo(db);
    expect(await demoFresh(db)).toBe(true);
  });

  it("accepts only a login or the guest as the person of a screen", () => {
    for (const ok of ["-", "aigul", "saule"]) expect(isView(ok)).toBe(true);
    for (const bad of ["", "--", "Aigul", "a\"b", "</script>", null, 5]) expect(isView(bad)).toBe(false);
  });
});
