"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Act } from "@/lib/show/scenario";
import type { FrameCall, FrameNews } from "./messages";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const isShown = (el: Element) => el.getClientRects().length > 0;
const isReady = (el: Element) => isShown(el) && !(el as HTMLButtonElement).disabled;

/** The first place that fits and is on the page now; waits for it, because pages and answers take a moment. */
async function find(at: string, ms: number, ok: (el: Element) => boolean = isShown): Promise<HTMLElement | null> {
  const end = Date.now() + ms;
  for (;;) {
    const el = [...document.querySelectorAll<HTMLElement>(at)].find(ok);
    if (el || Date.now() > end) return el ?? null;
    await sleep(80);
  }
}

/**
 * Lives in every screen of the stage. It does what the script says in the real page: moves a visible pointer to a
 * real button and clicks it, puts the light on a place, and shows fresh data when another screen saved something.
 */
export function FrameAgent() {
  const router = useRouter();
  const pointer = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const tell = (m: FrameNews) => window.parent.postMessage(m, window.location.origin);
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let gone = false;

    const place = () => {
      const box = light.current;
      if (!box) return;
      const el = target.current;
      if (!el?.isConnected || !isShown(el)) {
        box.dataset.on = "0";
        return;
      }
      const r = el.getBoundingClientRect();
      const pad = 8;
      box.style.transform = `translate(${r.left - pad}px, ${r.top - pad}px)`;
      box.style.width = `${r.width + pad * 2}px`;
      box.style.height = `${r.height + pad * 2}px`;
      box.dataset.on = "1";
    };
    // The page under the light can change its size at any time (answers, new rows).
    const follow = setInterval(place, 60);

    const reveal = async (el: HTMLElement, where: ScrollLogicalPosition) => {
      const r = el.getBoundingClientRect();
      if (where === "center" && r.top > 90 && r.bottom < window.innerHeight - 90) return;
      // A place taller than the screen is shown from its top, under the bar of the page.
      const head = document.querySelector(".topbar");
      const bar = head && getComputedStyle(head).position === "sticky" ? head.getBoundingClientRect().height : 0;
      const tall = r.height > window.innerHeight - bar - 60;
      const top = tall ? r.top + window.scrollY - bar - 24 : r.top + window.scrollY - (window.innerHeight + bar - r.height) / 2;
      window.scrollTo({ top: Math.max(0, top), behavior: quick ? "auto" : "smooth" });
      await sleep(quick ? 0 : 420);
    };

    const press = async (el: HTMLElement, fast: boolean) => {
      await reveal(el, "center");
      const p = pointer.current;
      if (p) {
        const r = el.getBoundingClientRect();
        p.style.transitionDuration = fast || quick ? "120ms" : "480ms";
        p.style.transform = `translate(${r.left + Math.min(r.width / 2, 120)}px, ${r.top + r.height / 2}px)`;
        p.dataset.on = "1";
        await sleep(fast || quick ? 130 : 520);
        p.dataset.tap = "1";
      }
      el.click();
      await sleep(fast ? 60 : 160);
      if (p) delete p.dataset.tap;
    };

    /** False when the page has no such place: the speaker is told instead of looking at nothing. */
    const doAct = async (a: Act): Promise<boolean> => {
      switch (a.do) {
        case "wait":
          await sleep(quick ? Math.min(a.ms, 300) : a.ms);
          return true;
        case "go":
          router.push(a.to);
          await sleep(300);
          return true;
        case "open": {
          const el = await find(a.at, 3000);
          if (el instanceof HTMLDetailsElement) el.open = true;
          return Boolean(el);
        }
        case "show": {
          const el = await find(a.at, 3000);
          if (!el) return false;
          target.current = el;
          await reveal(el, "start");
          return true;
        }
        case "type": {
          const el = await find(a.at, 3000);
          if (!(el instanceof HTMLInputElement)) return false;
          const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
          const text = a.text[document.documentElement.lang === "kk" ? 1 : 0];
          for (let n = 1; n <= text.length; n++) {
            set.call(el, text.slice(0, n));
            el.dispatchEvent(new Event("input", { bubbles: true }));
            await sleep(quick ? 0 : 22);
          }
          return true;
        }
        case "click": {
          const el = await find(a.at, 4000, isReady);
          if (!el) return false;
          // The light stays on what was asked to be seen, not on what was there before the click.
          target.current = null;
          if (!(a.once && el.getAttribute("aria-pressed") === "true")) await press(el, false);
          for (let n = 1; n < (a.repeat ?? 1); n++) {
            const again = await find(a.at, 1500, isReady);
            if (!again) break;
            await press(again, true);
          }
          return true;
        }
      }
    };

    let queue: Promise<void> = Promise.resolve();
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const m = e.data as FrameCall;
      if (m?.nz === "refresh") router.refresh();
      if (m?.nz !== "acts") return;
      queue = queue.then(async () => {
        let ok = true;
        for (const a of m.acts) {
          if (gone) return;
          if (!(await doAct(a))) {
            ok = false;
            break;
          }
        }
        if (pointer.current) pointer.current.dataset.on = "0";
        tell({ nz: "done", id: m.id, ok });
      });
    };
    // The clicker of the speaker works also after a click inside a screen.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "PageDown" && e.key !== "PageUp") return;
      e.preventDefault();
      tell({ nz: "key", key: e.key });
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("keydown", onKey);
    tell({ nz: "ready" });
    return () => {
      gone = true;
      clearInterval(follow);
      window.removeEventListener("message", onMessage);
      window.removeEventListener("keydown", onKey);
    };
  }, [router]);

  return (
    <>
      <div className="nzf-light" ref={light} data-on="0" aria-hidden="true" />
      <div className="nzf-pointer" ref={pointer} data-on="0" aria-hidden="true">
        <svg width="34" height="34" viewBox="0 0 24 24"><path d="M5 3l14 8.2-6.1 1.5L9.6 19z" fill="#1c1b33" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      </div>
    </>
  );
}
