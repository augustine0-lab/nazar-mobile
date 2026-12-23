import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/db";
import { sessions, users, type Role } from "@/db/schema";
import { createSession, userForSession } from "./authenticate";
import { demoEnabled } from "./demo-mode";
import { GUEST, isView, VIEW_HEADER } from "./show/view";

const COOKIE = "nazar_sid";

export async function startSession(userId: string) {
  const s = await createSession(getDb(), userId);
  (await cookies()).set(COOKIE, s.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_LOCAL_COOKIES !== "on",
    path: "/",
    expires: s.expiresAt,
  });
}

export async function endSession() {
  const jar = await cookies();
  const sid = jar.get(COOKIE)?.value;
  if (sid) await getDb().delete(sessions).where(eq(sessions.id, sid));
  jar.delete(COOKIE);
}

/** The demo person of this screen of the stage, "-" for a phone without a login, or null outside the show. */
export const frameView = cache(async (): Promise<string | null> => {
  if (!demoEnabled()) return null;
  const view = (await headers()).get(VIEW_HEADER);
  return isView(view) ? view : null;
});

export const currentUser = cache(async () => {
  const view = await frameView();
  if (view) return view === GUEST ? null : ((await getDb().query.users.findFirst({ where: eq(users.login, view) })) ?? null);
  const sid = (await cookies()).get(COOKIE)?.value;
  if (!sid) return null;
  return userForSession(getDb(), sid);
});

export async function requireUser(...roles: Role[]) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (roles.length && !roles.includes(user.role)) redirect("/");
  return user;
}

export const HOME_BY_ROLE: Record<Role, string> = {
  ADMIN: "/admin",
  TEACHER: "/teacher",
  PARENT: "/parent",
  PSYCHOLOGIST: "/psych",
  STUDENT: "/student",
};
