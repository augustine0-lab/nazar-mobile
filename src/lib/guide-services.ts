// What the team already knows about each technique, and what got in the way of the lessons: the reader's own children only.
import { desc, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import { trials } from "@/db/schema";
import { AccessDenied, can, type Actor } from "./access";
import * as D from "./domain";
import * as S from "./services";

export interface GuideKid {
  id: string;
  name: string;
}
export interface TechniqueNotes {
  inPlan: GuideKid[];
  running: GuideKid[];
  keep: GuideKid[];
  drop: GuideKid[];
}

/** Children without the parent's consent are left out altogether. */
export async function guideFor(db: DB, actor: Actor) {
  if (actor.role !== "TEACHER" && actor.role !== "PSYCHOLOGIST") throw new AccessDenied();
  const today = S.today();
  const kids: GuideKid[] = [];
  for (const k of await S.studentsForActor(db, actor))
    if (await can(db, actor, "VIEW_TRIAL", k.id)) kids.push({ id: k.id, name: k.displayName.split(" ")[0] });

  const notes = new Map<string, TechniqueNotes>();
  const of = (id: string) => notes.get(id) ?? notes.set(id, { inPlan: [], running: [], keep: [], drop: [] }).get(id)!;
  const [plans, marks, tried] = await Promise.all([
    Promise.all(kids.map((k) => S.planFor(db, k.id, today))),
    Promise.all(kids.map((k) => S.marksBetween(db, k.id, D.addDays(today, -7 * D.BARRIER_WEEKS), today))),
    kids.length ? db.query.trials.findMany({ where: inArray(trials.studentId, kids.map((k) => k.id)), orderBy: [desc(trials.startDate), desc(trials.createdAt)] }) : [],
  ]);
  const busy: GuideKid[] = [];
  kids.forEach((kid, i) => {
    for (const tq of plans[i]?.techniques ?? []) of(tq.id).inPlan.push(kid);
    const seen = new Set<string>();
    for (const t of tried.filter((x) => x.studentId === kid.id)) {
      if (t.status === "RUNNING") busy.push(kid);
      // Only the latest trial of a technique counts: the team may have changed its mind.
      if (seen.has(t.techniqueId)) continue;
      seen.add(t.techniqueId);
      const n = of(t.techniqueId);
      if (t.status === "RUNNING") n.running.push(kid);
      else if (t.decision === "KEEP") n.keep.push(kid);
      else if (t.decision === "DROP") n.drop.push(kid);
    }
  });
  return { kids, busy, notes, report: D.barrierReport(marks.flat()) };
}
