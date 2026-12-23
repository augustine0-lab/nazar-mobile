import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { resetDemo } from "@/db/seed";
import { demoEnabled } from "@/lib/demo-mode";
import { SHOW_CODE_RE, showHub } from "@/lib/show/hub";
import { apply, readState } from "@/lib/show/state";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const body = z.discriminatedUnion("cmd", [
  // From the stage only: "I am here" (and the show itself, when the server was restarted) and its own new state.
  z.object({ code: z.string().regex(SHOW_CODE_RE), cmd: z.literal("hello"), state: z.unknown() }),
  z.object({ code: z.string().regex(SHOW_CODE_RE), cmd: z.literal("set"), state: z.unknown() }),
  z.object({ code: z.string().regex(SHOW_CODE_RE), cmd: z.literal("reset") }),
  z.object({ code: z.string().regex(SHOW_CODE_RE), cmd: z.enum(["forward", "back", "again", "clock"]) }),
  z.object({ code: z.string().regex(SHOW_CODE_RE), cmd: z.literal("goto"), step: z.number().int() }),
  z.object({ code: z.string().regex(SHOW_CODE_RE), cmd: z.literal("extra"), id: z.string().max(20) }),
  z.object({ code: z.string().regex(SHOW_CODE_RE), cmd: z.literal("auto"), on: z.boolean() }),
]);

export async function POST(req: Request) {
  if (!demoEnabled()) return NextResponse.json({ error: "off" }, { status: 404 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad" }, { status: 400 });
  const c = parsed.data;
  const hub = showHub();
  const live = hub.live();
  let restored = false;

  if (c.cmd === "hello" && !hub.state(c.code)) {
    const state = readState(c.state);
    if (!state) return NextResponse.json({ error: "unknown" }, { status: 404 });
    if (live) return NextResponse.json({ error: "busy" }, { status: 409 });
    hub.create(c.code, state);
    restored = true;
  }
  const now = hub.state(c.code);
  if (!now) return NextResponse.json({ error: "unknown" }, { status: 404 });

  if (c.cmd === "hello") hub.beat(c.code);
  else if (c.cmd === "set") {
    const state = readState(c.state);
    if (!state || state.route !== now.route) return NextResponse.json({ error: "bad" }, { status: 400 });
    hub.set(c.code, state);
  } else if (c.cmd === "reset") {
    if (live && live !== c.code) return NextResponse.json({ error: "busy" }, { status: 409 });
    resetDemo(getDb());
    hub.set(c.code, apply(now, { cmd: "again" }, Date.now()));
  } else hub.set(c.code, apply(now, c, Date.now()));
  return NextResponse.json({ state: hub.state(c.code), now: Date.now(), restored });
}
