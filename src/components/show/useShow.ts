"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ShowMessage, ShowRole } from "@/lib/show/hub";
import type { ShowCommand, ShowState } from "@/lib/show/state";

export type Link = "wait" | "on" | "off" | "gone";

export async function postShow(body: object): Promise<{ status: number; state?: ShowState; restored?: boolean }> {
  try {
    const res = await fetch("/api/show", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    return { status: res.status, ...(res.ok ? ((await res.json()) as { state: ShowState; restored?: boolean }) : {}) };
  } catch {
    return { status: 0 };
  }
}

/**
 * Listens to a show. EventSource reconnects by itself after a dropped line, but not after a refusal (the server was
 * restarted and does not know the show yet), so `lost` runs then and the stream is opened again a little later.
 */
export function useShowStream(code: string, role: ShowRole, onMessage: (m: ShowMessage) => void, lost?: () => Promise<unknown>): [Link, () => void] {
  const [turn, setTurn] = useState(0);
  const [link, setLink] = useState<Link>("wait");
  const latest = useRef({ onMessage, lost });
  latest.current = { onMessage, lost };
  useEffect(() => {
    let es: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let refused = 0;
    // Cloud Run cuts a long stream every few minutes and it comes back in a moment: nobody needs to know.
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const off = () => {
      quiet ??= setTimeout(() => setLink((l) => (l === "gone" ? l : "off")), 4000);
    };
    const open = () => {
      es = new EventSource(`/api/show/events?show=${code}&role=${role}`);
      es.onmessage = (e) => {
        refused = 0;
        clearTimeout(quiet);
        quiet = undefined;
        setLink("on");
        latest.current.onMessage(JSON.parse(e.data) as ShowMessage);
      };
      es.onerror = () => {
        if (stopped || !es) return;
        if (es.readyState !== EventSource.CLOSED) return off();
        es = null;
        refused++;
        if (refused > 5) setLink("gone");
        else off();
        void Promise.resolve(latest.current.lost?.()).then(() => {
          if (!stopped) timer = setTimeout(open, 1500);
        });
      };
    };
    open();
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(quiet);
      es?.close();
    };
  }, [code, role, turn]);
  // A stopped server may hold an old stream open for a while after a new one has started: then ask for a new stream.
  return [link, useCallback(() => setTurn((n) => n + 1), [])];
}

/** Sends a command from a phone; the new state comes back through the stream to everyone. */
export const useCommand = (code: string) => useCallback((c: ShowCommand | { cmd: "reset" }) => postShow({ code, ...c }), [code]);

export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
