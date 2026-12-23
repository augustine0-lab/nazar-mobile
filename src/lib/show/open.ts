import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { classGroups, readings, students, users } from "@/db/schema";
import * as D from "@/lib/domain";
import * as Inc from "@/lib/inclusion-services";
import { GUEST } from "./view";
import type { Screen } from "./scenario";

const TEACHER = "aigul";

/** The class of the demo teacher; its ids are new after every reset, so they are looked up each time. */
async function demoClass() {
  const db = getDb();
  const teacher = await db.query.users.findFirst({ where: eq(users.login, TEACHER) });
  const cls = teacher && (await db.query.classGroups.findFirst({ where: eq(classGroups.teacherId, teacher.id) }));
  return teacher && cls ? { teacher: { id: teacher.id, role: teacher.role, schoolId: teacher.schoolId }, cls } : null;
}

// Both screens of the shelf step ask for the number at the same moment: they must get the same shelf.
let shelfQueue: Promise<unknown> = Promise.resolve();
async function shelfCode(people: number): Promise<string | null> {
  const next = shelfQueue.then(async () => {
    const c = await demoClass();
    if (!c) return null;
    const db = getDb();
    const open = await Inc.shelfOf(db, c.teacher, c.cls.id);
    return open?.code ?? (await Inc.openShelf(db, c.teacher, { classId: c.cls.id, people }));
  });
  shelfQueue = next.catch(() => null);
  return next;
}

/** The address of a screen with today's ids in it, or null when the demo school has no such person or page. */
export async function screenPath(screen: Pick<Screen, "to">, people: number): Promise<string | null> {
  const db = getDb();
  let path = screen.to;
  for (const [, key] of screen.to.matchAll(/\{(\w+)\}/g)) {
    let value: string | null | undefined;
    if (key === "shelf") value = await shelfCode(Math.min(D.SHELF_PEOPLE.max, Math.max(D.SHELF_PEOPLE.min, people)));
    else if (key === "reading") {
      const c = await demoClass();
      value = c && (await db.query.readings.findFirst({ where: eq(readings.classId, c.cls.id) }))?.id;
    } else {
      const u = await db.query.users.findFirst({ where: eq(users.login, key) });
      value = u && (await db.query.students.findFirst({ where: eq(students.userId, u.id) }))?.id;
    }
    if (!value) return null;
    path = path.replace(`{${key}}`, value);
  }
  return path;
}

export const viewOf = (screen: Pick<Screen, "as">) => screen.as ?? GUEST;
