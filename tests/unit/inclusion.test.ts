import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { openDb, type DB } from "@/db";
import * as s from "@/db/schema";
import { seed } from "@/db/seed";
import { AccessDenied, type Actor } from "@/lib/access";
import * as S from "@/lib/services";
import * as Inc from "@/lib/inclusion-services";
import { exportStudentData } from "@/lib/more-services";
import * as D from "@/lib/domain";

let db: DB;
const actor = (login: string): Actor => {
  const u = db.select().from(s.users).where(eq(s.users.login, login)).get()!;
  return { id: u.id, role: u.role, schoolId: u.schoolId };
};
const studentId = (login: string) => db.select().from(s.students).where(eq(s.students.userId, actor(login).id)).get()!.id;
const classOf = (login: string) => db.select().from(s.classGroups).where(eq(s.classGroups.teacherId, actor(login).id)).get()!.id;

beforeEach(() => {
  db = openDb(":memory:");
  migrate(db, { migrationsFolder: "./drizzle" });
  seed(db, S.today());
});

describe("the honest card", () => {
  async function markNo() {
    const miras = studentId("miras");
    const date = S.workDay();
    const goal = (await S.planFor(db, miras, date))!.goals.find((g) => g.place === "SCHOOL")!;
    const at = { studentId: miras, goalId: goal.id, date, lessonNo: 5 };
    await S.setMark(db, actor("aigul"), { ...at, value: "NO" });
    return at;
  }

  it("a NO without the support is not counted against the child", async () => {
    const at = await markNo();
    const before = (await S.daySummary(db, at.studentId, at.date)).tally;
    await S.explainMark(db, actor("aigul"), { ...at, supportGiven: false, barrier: "longTask" });
    const after = (await S.daySummary(db, at.studentId, at.date)).tally;
    expect(after.no).toBe(before.no - 1);
    expect(after.na).toBe(before.na + 1);
    // With the support given the NO counts again.
    await S.explainMark(db, actor("aigul"), { ...at, supportGiven: true });
    expect((await S.daySummary(db, at.studentId, at.date)).tally).toEqual(before);
  });

  it("the answers go away with the NO and do not come back with a new one", async () => {
    const at = await markNo();
    await S.explainMark(db, actor("aigul"), { ...at, supportGiven: false, barrier: "noise" });
    await S.setMark(db, actor("aigul"), { ...at, value: "YES" });
    await S.setMark(db, actor("aigul"), { ...at, value: "NO" });
    const m = (await S.marksBetween(db, at.studentId, at.date, at.date)).find((x) => x.goalId === at.goalId && x.lessonNo === 5)!;
    expect([m.supportGiven, m.barrier]).toEqual([null, null]);
    await S.setMark(db, actor("aigul"), { ...at, value: "YES" });
    await expect(S.explainMark(db, actor("aigul"), { ...at, barrier: "noise" })).rejects.toThrow(S.UserError);
  });

  it("only the child's teacher answers; the summary is for the teacher and the psychologist", async () => {
    const at = await markNo();
    for (const who of ["gulnar", "saule", "nurlan", "miras"])
      await expect(S.explainMark(db, actor(who), { ...at, barrier: "noise" }), who).rejects.toThrow(AccessDenied);
    for (const who of ["gulnar", "miras", "nurlan"]) await expect(Inc.barriersOf(db, actor(who), at.studentId), who).rejects.toThrow(AccessDenied);
    const report = await Inc.barriersOf(db, actor("saule"), at.studentId);
    expect(report.barriers[0]).toEqual({ barrier: "longTask", n: 4 });
    expect(report.explained).toBe(7);
    expect(report.excused).toBe(2);
  });

  it("the parent's download says which marks count, without the notes about the lesson", async () => {
    const data = await exportStudentData(db, actor("gulnar"), studentId("miras"));
    expect(data.marks.filter((m) => !m.counted)).toHaveLength(2);
    expect(JSON.stringify(data.marks)).not.toMatch(/barrier|supportGiven/);
  });

  it("the map of hard minutes and the best weekday leave excused marks out too", () => {
    const no = { date: "2026-12-21", lessonNo: 1, value: "NO" };
    expect(D.hardGrid([no, { ...no, supportGiven: false }], D.weekday).cells[0].rated).toBe(1);
    expect(D.bestWeekday([{ ...no, supportGiven: false }], D.weekday, 1)).toBeNull();
  });
});

describe("the support shelf", () => {
  const take = (code: string, support: string, n: number, from = 0) =>
    Promise.all(Array.from({ length: n }, (_, i) => Inc.takeSupport(db, { code, support, device: `d${from + i}` })));

  it("hides small numbers and says when the task is the problem", async () => {
    const cls = classOf("aigul");
    const code = await Inc.openShelf(db, actor("aigul"), { classId: cls, people: 12 });
    await take(code, "steps", 2);
    const steps = async () => (await Inc.shelfState(db, actor("aigul"), cls))!.counts.find((c) => c.support === "steps")!;
    expect(await steps()).toEqual({ support: "steps", n: null, forAll: false });
    await take(code, "steps", 3); // two of them are the same browsers
    expect(await steps()).toEqual({ support: "steps", n: 3, forAll: false });
    await take(code, "steps", 1, 10);
    expect(await steps()).toEqual({ support: "steps", n: 4, forAll: true });
    await Inc.clearShelf(db, actor("aigul"), cls);
    expect((await steps()).n).toBe(0);
    expect(await Inc.shelfOpen(db, code)).toBe(true);
  });

  it("stores neither the browser's number nor anything about a person", async () => {
    const code = await Inc.openShelf(db, actor("aigul"), { classId: classOf("aigul"), people: 25 });
    await Inc.takeSupport(db, { code, support: "move", device: "my-browser" });
    const row = db.select().from(s.shelfPicks).get()!;
    expect(Object.keys(row).sort()).toEqual(["device", "shelfId", "support"]);
    expect(row.device).not.toContain("my-browser");
  });

  it("takes nothing on a wrong, closed or expired shelf, and closing deletes everything", async () => {
    const cls = classOf("aigul");
    const code = await Inc.openShelf(db, actor("aigul"), { classId: cls, people: 25 });
    expect(await Inc.takeSupport(db, { code, support: "pills", device: "a" })).toBe(false);
    expect(await Inc.takeSupport(db, { code: "' OR 1", support: "steps", device: "a" })).toBe(false);
    const later = new Date(Date.now() + (D.SHELF_HOURS + 1) * 3_600_000);
    expect(await Inc.takeSupport(db, { code, support: "steps", device: "a" }, later)).toBe(false);
    expect(await Inc.takeSupport(db, { code, support: "steps", device: "a" })).toBe(true);
    await Inc.closeShelf(db, actor("aigul"), cls);
    expect(db.select().from(s.shelfPicks).all()).toHaveLength(0);
    expect(await Inc.takeSupport(db, { code, support: "steps", device: "a" })).toBe(false);
  });

  it("belongs to the class teacher", async () => {
    const cls = classOf("aigul");
    for (const who of ["nurlan", "saule", "miras", "gulnar"]) {
      await expect(Inc.openShelf(db, actor(who), { classId: cls, people: 25 }), who).rejects.toThrow(AccessDenied);
      await expect(Inc.shelfState(db, actor(who), cls), who).rejects.toThrow(AccessDenied);
    }
    await expect(Inc.openShelf(db, actor("aigul"), { classId: cls, people: 1 })).rejects.toThrow(S.UserError);
  });
});

describe("the lesson crash test", () => {
  const stage = (kind: D.StageKind, minutes: number, more: Partial<D.Stage> = {}): D.Stage => ({ kind, text: kind, minutes, steps: 1, warn: true, ...more });
  const rules = (stages: D.Stage[]) => D.crashTest(stages).findings.map((f) => `${f.rule} ${f.stage} ${f.from}-${f.to}`);

  it("finds each problem at its minute", () => {
    expect(rules([stage("listen", 10), stage("move", 2), stage("write", 10)])).toEqual([]);
    expect(rules([stage("listen", 14)])).toEqual(["long 0 10-14"]);
    expect(rules([stage("listen", 5, { steps: 3 })])).toEqual(["steps 0 0-2"]);
    expect(rules([stage("listen", 5, { warn: false }), stage("write", 5, { warn: false })])).toEqual(["switch 0 4-5"]);
  });

  it("counts sitting across stages and starts again after movement", () => {
    expect(rules([stage("listen", 10), stage("write", 10), stage("talk", 5), stage("write", 5)])).toEqual(["sit 2 20-30"]);
    expect(rules([stage("listen", 10), stage("write", 8), stage("move", 2), stage("write", 10)])).toEqual([]);
  });

  it("every finding can be fixed, the lesson keeps its length, and the red goes away", () => {
    let stages = [stage("listen", 3, { warn: false }), stage("listen", 12, { warn: false, steps: 4 }), stage("write", 15, { warn: false }), stage("talk", 10)];
    expect(D.crashTest(stages).red).toBeGreaterThan(5);
    for (let i = 0; i < 20 && D.crashTest(stages).findings.length; i++) {
      stages = D.fixStage(stages, D.crashTest(stages).findings[0], "move");
      expect(stages.reduce((a, x) => a + x.minutes, 0)).toBe(40);
      expect(stages.every((x) => x.minutes >= 1)).toBe(true);
    }
    expect(D.crashTest(stages).red).toBe(0);
    expect(stages.length).toBeLessThanOrEqual(D.MAX_BOARD_STEPS);
  });

  it("puts the movement at the start when the limit falls on a border of two stages", () => {
    const stages = [stage("write", 10), stage("write", 10), stage("talk", 6)];
    const next = D.fixStage(stages, D.crashTest(stages).findings[0], "move");
    expect(next.map((x) => [x.kind, x.minutes])).toEqual([["write", 10], ["write", 10], ["move", 2], ["talk", 4]]);
    expect(D.crashTest(next).red).toBe(0);
  });

  it("goes to the board and back", () => {
    const text = D.boardStepsToText(D.stagesToBoard([stage("move", 3, { text: "a | b" }), stage("write", 7)]));
    expect(D.stagesFromBoard(D.parseBoardSteps(text)).map((x) => [x.kind, x.text, x.minutes])).toEqual([["move", "a / b", 3], ["write", "write", 7]]);
  });
});

describe("«Один экран, одно дело»", () => {
  const all = { plan: false, mood: true, schedule: true, homework: true, bag: true };
  it("shows the first open thing for the part of the day", () => {
    expect([7, 11, 12, 17, 18, 22].map(D.dayPart)).toEqual(["morning", "morning", "afternoon", "afternoon", "evening", "evening"]);
    expect(D.DAY_PARTS.map((p) => D.nowKind(p, all))).toEqual(["mood", "homework", "bag"]);
    expect(D.nowKind("morning", { ...all, mood: false })).toBe("schedule");
    expect(D.nowKind("evening", { ...all, bag: false })).toBe("homework");
    // A new plan about the child is asked about, but not before the morning mood and the evening bag.
    expect(D.DAY_PARTS.map((p) => D.nowKind(p, { ...all, plan: true }))).toEqual(["mood", "plan", "bag"]);
    expect(D.nowKind("morning", { plan: false, mood: false, schedule: false, homework: true, bag: true })).toBe("rest");
  });
});
