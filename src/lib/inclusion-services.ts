// Services for the honest card's summary, the support shelf, the child's word about the plan and the class portrait.
// Same rules as services.ts.
import { createHash, randomInt } from "node:crypto";
import { and, count, countDistinct, eq, isNull, lte } from "drizzle-orm";
import type { DB } from "@/db";
import { classPortraits, planVoices, portraitAnswers, shelfPicks, shelves } from "@/db/schema";
import { AccessDenied, assertCan, type Actor } from "./access";
import { assertClassTeacher } from "./concept-services";
import * as D from "./domain";
import { adultsOf, notify } from "./notify";
import * as S from "./services";

/* =========================== the honest card =========================== */

/** What got in the way of the lessons over the last weeks. For the teacher and the psychologist only. */
export async function barriersOf(db: DB, actor: Actor, studentId: string) {
  if (actor.role !== "TEACHER" && actor.role !== "PSYCHOLOGIST") throw new AccessDenied();
  await assertCan(db, actor, "VIEW", studentId);
  const to = S.today();
  return D.barrierReport(await S.marksBetween(db, studentId, D.addDays(to, -7 * D.BARRIER_WEEKS), to));
}

/* =========================== the support shelf =========================== */

/** More browsers than this on one shelf is not a class: someone is playing with the link. */
const MAX_DEVICES = 200;

const liveShelf = (s: typeof shelves.$inferSelect | undefined, now: Date) => (s && s.expiresAt > now ? s : null);

/** The class shelf that is open now, or null. */
export async function shelfOf(db: DB, actor: Actor, classId: string, now = new Date()) {
  await assertClassTeacher(db, actor, classId);
  return liveShelf(await db.query.shelves.findFirst({ where: eq(shelves.classId, classId) }), now);
}

/** Opens a new shelf for the class. The old one and everything taken from it are deleted. */
export async function openShelf(db: DB, actor: Actor, input: { classId: string; people: number }, now = new Date()) {
  await assertClassTeacher(db, actor, input.classId);
  const { people } = input;
  if (!Number.isInteger(people) || people < D.SHELF_PEOPLE.min || people > D.SHELF_PEOPLE.max)
    throw new S.UserError([{ key: "err.shelfPeople", params: { min: D.SHELF_PEOPLE.min, max: D.SHELF_PEOPLE.max } }]);
  let code = "";
  do code = String(randomInt(100_000, 1_000_000));
  while (await db.query.shelves.findFirst({ where: eq(shelves.code, code) }));
  db.transaction((tx) => {
    // Shelves of other classes that ran out go too: nothing taken from a shelf is kept.
    tx.delete(shelves).where(lte(shelves.expiresAt, now)).run();
    tx.delete(shelves).where(eq(shelves.classId, input.classId)).run();
    tx.insert(shelves)
      .values({ classId: input.classId, code, people, createdById: actor.id, createdAt: now, expiresAt: new Date(now.getTime() + D.SHELF_HOURS * 3_600_000) })
      .run();
  });
  S.audit(db, actor, "shelf.open", null, { classId: input.classId, people });
  return code;
}

/** Puts every support back before the next task; the code stays the same. */
export async function clearShelf(db: DB, actor: Actor, classId: string) {
  const shelf = await shelfOf(db, actor, classId);
  if (shelf) db.delete(shelfPicks).where(eq(shelfPicks.shelfId, shelf.id)).run();
}

export async function closeShelf(db: DB, actor: Actor, classId: string) {
  await assertClassTeacher(db, actor, classId);
  db.delete(shelves).where(eq(shelves.classId, classId)).run();
}

/** What the class took, without names and without small numbers. */
export async function shelfState(db: DB, actor: Actor, classId: string) {
  const shelf = await shelfOf(db, actor, classId);
  if (!shelf) return null;
  const picks = await db.select({ support: shelfPicks.support }).from(shelfPicks).where(eq(shelfPicks.shelfId, shelf.id));
  return { people: shelf.people, counts: D.shelfCounts(picks, shelf.people) };
}

/** Is there an open shelf with this number? The only thing the public page asks. */
export async function shelfOpen(db: DB, code: string, now = new Date()) {
  if (!D.SHELF_CODE_RE.test(code)) return false;
  return Boolean(liveShelf(await db.query.shelves.findFirst({ where: eq(shelves.code, code) }), now));
}

/** No actor: anyone in the room with the number takes a support. False when the shelf is closed or full. */
export async function takeSupport(db: DB, input: { code: string; support: string; device: string }, now = new Date()) {
  if (!D.SHELF_CODE_RE.test(input.code) || !D.isShelfSupport(input.support)) return false;
  const shelf = liveShelf(await db.query.shelves.findFirst({ where: eq(shelves.code, input.code) }), now);
  if (!shelf) return false;
  // Mixed with the shelf, so the same browser on two shelves cannot be recognised.
  const device = createHash("sha256").update(`${shelf.id}:${input.device}`).digest("hex").slice(0, 32);
  const [{ mine }] = await db.select({ mine: count() }).from(shelfPicks).where(and(eq(shelfPicks.shelfId, shelf.id), eq(shelfPicks.device, device)));
  if (!mine) {
    const [{ devices }] = await db.select({ devices: countDistinct(shelfPicks.device) }).from(shelfPicks).where(eq(shelfPicks.shelfId, shelf.id));
    if (devices >= MAX_DEVICES) return false;
  }
  db.insert(shelfPicks).values({ shelfId: shelf.id, device, support: input.support }).onConflictDoNothing().run();
  return true;
}

/* =========================== the child's word about the plan =========================== */

/** Answers of the child to the versions of the plan, by plan id. */
export async function voicesOf(db: DB, actor: Actor, studentId: string) {
  await assertCan(db, actor, "VIEW_VOICE", studentId);
  const rows = await db.query.planVoices.findMany({ where: eq(planVoices.studentId, studentId) });
  return new Map(rows.map((r) => [r.planId, r]));
}

/** The plan the child is asked about: the one that waits for the parent, else the one in force. */
export async function planToVoice(db: DB, studentId: string) {
  const plans = await S.plansOf(db, studentId);
  return plans.find((p) => p.status === "PENDING") ?? plans.find((p) => p.status === "ACTIVE") ?? null;
}

export async function saveVoice(
  db: DB,
  actor: Actor,
  input: { studentId: string; planId: string; answers: Record<string, string>; asks: string[] },
  now = new Date(),
) {
  await assertCan(db, actor, "VOICE_PLAN", input.studentId);
  const plan = await planToVoice(db, input.studentId);
  // The plan was replaced while the child was answering: the answers belong to goals that are no longer there.
  if (!plan || plan.id !== input.planId) throw new S.UserError([{ key: "err.voicePlan" }]);
  const voice = D.cleanVoice(plan.goals.map((g) => g.id), input.answers, input.asks);
  if (!voice) throw new S.UserError([{ key: "err.voiceAnswers" }]);
  const row = { ...voice, answeredAt: now };
  db.insert(planVoices).values({ planId: plan.id, studentId: input.studentId, ...row }).onConflictDoUpdate({ target: planVoices.planId, set: row }).run();
  S.audit(db, actor, "plan.voice", input.studentId, { version: plan.version });
  const { student } = await S.getStudent(db, input.studentId);
  const parents = (await adultsOf(db, input.studentId)).filter((a) => a.role === "PARENT").map((a) => a.id);
  const key = Object.values(voice.answers).every((a) => a === "FITS") ? "ntf.voiceFits" : "ntf.voiceChange";
  notify(db, [plan.authorId], key, { child: student.displayName }, input.studentId, `/psych/student/${input.studentId}#voice`);
  notify(db, parents, key, { child: student.displayName }, input.studentId, `/parent/plan?child=${input.studentId}#voice`);
}

/* =========================== the class portrait =========================== */

const collecting = (p: typeof classPortraits.$inferSelect | undefined, now: Date) => (p && !p.summary && p.expiresAt > now ? p : null);

/** The class portrait: collecting answers, finished, or none. While answers come in, only their number is known. */
export async function portraitOf(db: DB, actor: Actor, classId: string, now = new Date()) {
  await assertClassTeacher(db, actor, classId);
  const p = await db.query.classPortraits.findFirst({ where: eq(classPortraits.classId, classId) });
  if (p?.summary) return { status: "DONE" as const, summary: p.summary, date: p.createdAt };
  if (!collecting(p, now)) return null;
  const [{ people }] = await db.select({ people: count() }).from(portraitAnswers).where(eq(portraitAnswers.portraitId, p!.id));
  return { status: "OPEN" as const, code: p!.code, people };
}

/** Starts a new portrait. The old one of this class is deleted, and so are unfinished ones that ran out. */
export async function openPortrait(db: DB, actor: Actor, classId: string, now = new Date()) {
  await assertClassTeacher(db, actor, classId);
  let code = "";
  do code = String(randomInt(100_000, 1_000_000));
  while (await db.query.classPortraits.findFirst({ where: eq(classPortraits.code, code) }));
  db.transaction((tx) => {
    tx.delete(classPortraits).where(and(lte(classPortraits.expiresAt, now), isNull(classPortraits.summary))).run();
    tx.delete(classPortraits).where(eq(classPortraits.classId, classId)).run();
    tx.insert(classPortraits)
      .values({ classId, code, createdById: actor.id, createdAt: now, expiresAt: new Date(now.getTime() + D.PORTRAIT_HOURS * 3_600_000) })
      .run();
  });
  S.audit(db, actor, "portrait.open", null, { classId });
  return code;
}

/** Counts the answers and deletes them at once: from here on nobody can see who chose what. */
export async function finishPortrait(db: DB, actor: Actor, classId: string, now = new Date()) {
  await assertClassTeacher(db, actor, classId);
  const p = collecting(await db.query.classPortraits.findFirst({ where: eq(classPortraits.classId, classId) }), now);
  if (!p) throw new S.UserError([{ key: "err.portraitClosed" }]);
  db.transaction((tx) => {
    const rows = tx.select({ answers: portraitAnswers.answers }).from(portraitAnswers).where(eq(portraitAnswers.portraitId, p.id)).all();
    if (rows.length < D.PORTRAIT_MIN_PEOPLE) throw new S.UserError([{ key: "err.portraitFew", params: { min: D.PORTRAIT_MIN_PEOPLE } }]);
    tx.update(classPortraits).set({ summary: D.portraitSummary(rows.map((r) => r.answers)) }).where(eq(classPortraits.id, p.id)).run();
    tx.delete(portraitAnswers).where(eq(portraitAnswers.portraitId, p.id)).run();
  });
}

export async function deletePortrait(db: DB, actor: Actor, classId: string) {
  await assertClassTeacher(db, actor, classId);
  db.delete(classPortraits).where(eq(classPortraits.classId, classId)).run();
}

export async function portraitOpen(db: DB, code: string, now = new Date()) {
  if (!D.SHELF_CODE_RE.test(code)) return false;
  return Boolean(collecting(await db.query.classPortraits.findFirst({ where: eq(classPortraits.code, code) }), now));
}

/** No actor: anyone in the room with the number answers. A second answer from the same browser replaces the first. */
export async function answerPortrait(db: DB, input: { code: string; answers: string; device: string }, now = new Date()) {
  if (!D.SHELF_CODE_RE.test(input.code) || !D.PORTRAIT_RE.test(input.answers)) return false;
  const p = collecting(await db.query.classPortraits.findFirst({ where: eq(classPortraits.code, input.code) }), now);
  if (!p) return false;
  const device = createHash("sha256").update(`${p.id}:${input.device}`).digest("hex").slice(0, 32);
  const all = await db.select({ device: portraitAnswers.device }).from(portraitAnswers).where(eq(portraitAnswers.portraitId, p.id));
  if (all.length >= MAX_DEVICES && !all.some((x) => x.device === device)) return false;
  db.insert(portraitAnswers).values({ portraitId: p.id, device, answers: input.answers })
    .onConflictDoUpdate({ target: [portraitAnswers.portraitId, portraitAnswers.device], set: { answers: input.answers } }).run();
  return true;
}
