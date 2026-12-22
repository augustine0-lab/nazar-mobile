import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { AccessDenied } from "@/lib/access";
import { portraitOf } from "@/lib/inclusion-services";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** How many people answered, for the teacher's screen: ?class=<id>. The answers themselves are not sent. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const p = await portraitOf(getDb(), user, new URL(req.url).searchParams.get("class") ?? "");
    return NextResponse.json({ people: p?.status === "OPEN" ? p.people : null }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof AccessDenied) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    throw e;
  }
}
