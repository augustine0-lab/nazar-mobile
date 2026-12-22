// Services for the honest card's summary and the support shelf. Same rules as services.ts.
import { createHash, randomInt } from "node:crypto";
import { and, count, countDistinct, eq, lte } from "drizzle-orm";
import type { DB } from "@/db";
import { shelfPicks, shelves } from "@/db/schema";
import { AccessDenied, assertCan, type Actor } from "./access";
import { assertClassTeacher } from "./concept-services";
import * as D from "./domain";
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
