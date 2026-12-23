import { demoEnabled } from "@/lib/demo-mode";
import { SHOW_CODE_RE, showHub } from "@/lib/show/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PING_MS = 15_000;

/** The live state of a show for the stage and the phones (server-sent events). Holds no children's data. */
export async function GET(req: Request) {
  if (!demoEnabled()) return new Response("not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const code = q.get("show") ?? "";
  const role = q.get("role") === "stage" ? "stage" : "remote";
  const hub = showHub();
  if (!SHOW_CODE_RE.test(code) || !hub.state(code)) return new Response("not found", { status: 404 });
  const id = crypto.randomUUID();
  const enc = new TextEncoder();
  let ping: ReturnType<typeof setInterval> | undefined;
  let done = false;
  const leave = () => {
    if (done) return;
    done = true;
    clearInterval(ping);
    hub.disconnect(code, id);
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (chunk: string) => {
        if (done) return;
        try {
          controller.enqueue(enc.encode(chunk));
        } catch {
          leave();
        }
      };
      req.signal.addEventListener("abort", () => {
        leave();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
      ping = setInterval(() => write(": ping\n\n"), PING_MS);
      write("retry: 1500\n\n");
      hub.connect(code, id, { role, send: (m) => write(`data: ${JSON.stringify(m)}\n\n`) });
    },
    cancel: leave,
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
