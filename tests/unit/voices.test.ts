import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { openDb, type DB } from "@/db";
import * as s from "@/db/schema";
import { seed } from "@/db/seed";
import { AccessDenied, type Actor } from "@/lib/access";
import { translate, LANGS, type MsgKey } from "@/lib/i18n";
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

describe("the child's word about the plan", () => {
  const answer = async (login: string, value: string, asks: string[] = []) => {
    const id = studentId(login);
    const plan = (await Inc.planToVoice(db, id))!;
    return { studentId: id, planId: plan.id, answers: Object.fromEntries(plan.goals.map((g) => [g.id, value])), asks };
  };

  it("is asked about the plan that waits for the parent, and every adult of the team hears it", async () => {
    const input = await answer("aliya", "CHANGE", ["move"]);
    expect(db.select().from(s.supportPlans).where(eq(s.supportPlans.id, input.planId)).get()!.status).toBe("PENDING");
    await Inc.saveVoice(db, actor("aliya"), input);
    for (const who of ["aigul", "erlan", "saule", "aliya"]) {
      const v = (await Inc.voicesOf(db, actor(who), input.studentId)).get(input.planId)!;
      expect(v.asks, who).toEqual(["move"]);
    }
    const told = db.select().from(s.notifications).all().filter((n) => n.kind === "ntf.voiceChange").map((n) => n.userId);
    expect(told.sort()).toEqual([actor("saule").id, actor("erlan").id].sort());
  });

  it("only the child answers, and strangers do not read it", async () => {
    const input = await answer("aliya", "FITS");
    for (const who of ["aigul", "erlan", "saule", "miras", "admin"]) await expect(Inc.saveVoice(db, actor(who), input), who).rejects.toThrow(AccessDenied);
    for (const who of ["gulnar", "nurlan", "admin", "miras"]) await expect(Inc.voicesOf(db, actor(who), input.studentId), who).rejects.toThrow(AccessDenied);
  });

  it("refuses half an answer, unknown words, too many asks and an old plan; a new answer replaces the old one", async () => {
    const input = await answer("miras", "FITS");
    const [first, ...rest] = Object.keys(input.answers);
    const bad = [
      { ...input, answers: Object.fromEntries(rest.map((id) => [id, "FITS"])) },
      { ...input, answers: { ...input.answers, [first]: "MAYBE" } },
      { ...input, asks: ["steps", "warn", "move", "wait"] },
      { ...input, planId: (await answer("aliya", "FITS")).planId },
    ];
    for (const b of bad) await expect(Inc.saveVoice(db, actor("miras"), b)).rejects.toThrow(S.UserError);
    await Inc.saveVoice(db, actor("miras"), { ...input, asks: ["ask", "nonsense"] });
    const v = (await Inc.voicesOf(db, actor("miras"), input.studentId)).get(input.planId)!;
    expect(v.asks).toEqual(["ask"]);
    expect(Object.values(v.answers)).toEqual(Object.values(input.answers));
  });

  it("does not block the parent, is in the family's export and goes away with the revoked consent", async () => {
    const aliya = await answer("aliya", "FITS");
    await S.approvePlan(db, actor("erlan"), aliya);
    const miras = studentId("miras");
    expect((await exportStudentData(db, actor("gulnar"), miras)).childsWordAboutPlans).toHaveLength(1);
    db.update(s.consents).set({ revokedAt: new Date(0) }).where(eq(s.consents.studentId, miras)).run();
    await expect(Inc.voicesOf(db, actor("aigul"), miras)).rejects.toThrow(AccessDenied);
    await S.purgeRevokedData(db);
    expect(db.select().from(s.planVoices).where(eq(s.planVoices.studentId, miras)).all()).toHaveLength(0);
  });

  it("the adults' promise is saved with the goal", async () => {
    const id = studentId("miras");
    const goal = { adultText: "Начинает с первого шага", childText: "Начинаю", place: "SCHOOL" as const };
    await S.submitPlan(db, actor("saule"), { studentId: id, goals: [{ ...goal, promise: "  Скажем по одному шагу " }, { ...goal, promise: " " }], goalLineage: [null, null], thresholdPct: 70, workMinutes: 10, breakMinutes: 3, techniqueIds: [] });
    expect((await Inc.planToVoice(db, id))!.goals.map((g) => g.promise)).toEqual(["Скажем по одному шагу", null]);
  });
});

describe("who is this goal for", () => {
  it.each([
    ["Остаётся на месте до конца задания", "sit"],
    ["Не  вертится на уроке", "sit"],
    ["Тапсырма аяқталғанша орнында отырады", "sit"],
    ["Поднимает руку, а не выкрикивает", "shout"],
    ["Қол көтереді, айғайламайды", "shout"],
    ["Смотрит в глаза, когда слушает", "eyes"],
    ["Мұғалімнің көзіне қарайды", "eyes"],
    ["Выполняет инструкцию с первого раза", "first"],
    ["Нұсқауды бірінші реттен орындайды", "first"],
    ["Не мешает другим", "bother"],
    ["Начинает задание в течение 2 минут", null],
    ["Записывает домашнее задание", null],
    ["Портфелін кешке жинайды", null],
    ["Работает в паре без конфликтов", null],
    ["", null],
  ])("%s → %s", (text, flag) => expect(D.goalFlag(text)).toBe(flag));

  it("never flags its own rewording", () => {
    for (const lang of LANGS) for (const f of D.GOAL_FLAGS) expect(D.goalFlag(translate(lang, `goal.${f}.adult` as MsgKey)), `${lang} ${f}`).toBeNull();
  });
});

describe("the class portrait", () => {
  const cls = () => classOf("aigul");
  const collect = async (answers: string[]) => {
    const code = await Inc.openPortrait(db, actor("aigul"), cls());
    for (const [i, a] of answers.entries()) expect(await Inc.answerPortrait(db, { code, answers: a, device: `d${i}` })).toBe(true);
    return code;
  };

  it("the «average pupil» matches nobody even when every single answer is popular", () => {
    // Every column has three «a» of five, so the average set is aaaaaa, and none of the five has it.
    const p = D.portraitSummary(["aaabbb", "bbbaaa", "aabbaa", "abaaab", "baaaba"]);
    expect(p).toMatchObject({ people: 5, sets: 5, average: 0 });
    expect(D.portraitSummary(Array(6).fill("ababab"))).toMatchObject({ sets: 1, average: 6 });
    // A tie favours the «average pupil»: both sides count as usual.
    expect(D.portraitSummary(["aaaaaa", "bbbbbb"]).average).toBe(2);
  });

  it("one or two people are never counted out loud, not even by subtraction", () => {
    const rows = D.portraitRows(D.portraitSummary([...Array(8).fill("aaaaaa"), "baaaaa", "baaaaa"]));
    expect(rows[0]).toMatchObject({ a: "most", b: "few", both: false });
    expect(rows[1]).toMatchObject({ a: 10, b: 0, both: false });
  });

  it("deletes the single answers when it is shown and keeps only counts", async () => {
    await collect(["aaaaaa", "aaaaab", "bbbbbb", "bbbbba"]);
    await expect(Inc.finishPortrait(db, actor("aigul"), cls())).rejects.toThrow(S.UserError);
    const code = db.select().from(s.classPortraits).get()!.code;
    await Inc.answerPortrait(db, { code, answers: "abbbba", device: "d9" });
    // The same phone answers again: one person, the last answer.
    await Inc.answerPortrait(db, { code, answers: "abbbbb", device: "d9" });
    expect(await Inc.portraitOf(db, actor("aigul"), cls())).toEqual({ status: "OPEN", code, people: 5 });
    await Inc.finishPortrait(db, actor("aigul"), cls());
    expect(db.select().from(s.portraitAnswers).all()).toHaveLength(0);
    expect(await Inc.portraitOf(db, actor("aigul"), cls())).toMatchObject({ status: "DONE", summary: { people: 5, sets: 5 } });
    expect(await Inc.answerPortrait(db, { code, answers: "aaaaaa", device: "late" })).toBe(false);
  });

  it("takes nothing wrong or late, and only the class teacher sees it", async () => {
    const code = await collect([]);
    for (const answers of ["aaaaa", "aaaaaaa", "aaaaac", ""]) expect(await Inc.answerPortrait(db, { code, answers, device: "x" })).toBe(false);
    expect(await Inc.answerPortrait(db, { code: "12", answers: "aaaaaa", device: "x" })).toBe(false);
    expect(await Inc.answerPortrait(db, { code, answers: "aaaaaa", device: "x" }, new Date(Date.now() + 4 * 3_600_000))).toBe(false);
    for (const who of ["nurlan", "gulnar", "saule", "miras", "admin"]) await expect(Inc.portraitOf(db, actor(who), cls()), who).rejects.toThrow(AccessDenied);
  });

  it("tells the crash test how many people of this class a finding is hard for", () => {
    const p = D.portraitSummary(["aabaaa", "aabaaa", "aabaaa", "aaaaab", "aaaaaa"]);
    // Three of five, but the other two are too few to be a number.
    expect(D.hardFor(p, "steps")).toBe("most");
    expect(D.hardFor(D.portraitSummary(["aabaaa", "aabaaa", "aabaaa", ...Array(4).fill("aaaaaa")]), "steps")).toBe(3);
    expect(D.hardFor(p, "switch")).toBeNull();
    expect(D.hardFor(p, "sit")).toBeNull();
  });
});
