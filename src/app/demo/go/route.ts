import { demoEnabled } from "@/lib/demo-mode";
import { showHub } from "@/lib/show/hub";
import { screenPath, viewOf } from "@/lib/show/open";
import { stepById } from "@/lib/show/scenario";
import { VIEW_PARAM } from "@/lib/show/view";
import { SHELF_PEOPLE } from "@/lib/domain";

export const dynamic = "force-dynamic";

/** Opens a screen of a step: finds today's ids and sends the frame to the real page. */
export async function GET(req: Request) {
  if (!demoEnabled()) return new Response("not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const screen = stepById(q.get("step") ?? "")?.screens[q.get("f") === "1" ? 1 : 0];
  const path = screen && (await screenPath(screen, showHub().state(q.get("show") ?? "")?.people ?? SHELF_PEOPLE.default));
  if (!screen || !path) return new Response("not found", { status: 404 });
  // A relative address: behind Cloud Run the server does not know its own name.
  return new Response(null, { status: 307, headers: { Location: `${path}${path.includes("?") ? "&" : "?"}${VIEW_PARAM}=${viewOf(screen)}`, "Cache-Control": "no-store" } });
}
