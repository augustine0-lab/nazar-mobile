import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { AccessDenied } from "@/lib/access";
import { shelfState } from "@/lib/inclusion-services";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Counts of the class shelf for the teacher's screen: ?class=<id>. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const state = await shelfState(getDb(), user, new URL(req.url).searchParams.get("class") ?? "");
    return NextResponse.json({ state }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof AccessDenied) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    throw e;
  }
}
