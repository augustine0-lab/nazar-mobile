import "server-only";
import type { DB } from "@/db";

/** The demo school is as it was created: marks, answers, plans and shelves all leave a line in the journal when saved. */
export async function demoFresh(db: DB): Promise<boolean> {
  return !(await db.query.auditLog.findFirst());
}
