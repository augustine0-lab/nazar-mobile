"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

type Mark = "ok" | "warn" | "wait";

/** What can go wrong in front of people, checked before they come. */
export function ReadyCheck({ fresh, ai }: { fresh: boolean; ai: boolean }) {
  const { t } = useI18n();
  const [ms, setMs] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [media, setMedia] = useState<"ask" | "ok" | "no">("ask");

  useEffect(() => {
    let gone = false;
    const read = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener("resize", read);
    void (async () => {
      const times: number[] = [];
      try {
        for (let i = 0; i < 4; i++) {
          const from = performance.now();
          const res = await fetch("/api/health", { cache: "no-store" });
          if (!res.ok) throw new Error();
          times.push(performance.now() - from);
        }
        // The first answer also opens the connection, so it is left out.
        if (!gone) setMs(Math.round(times.slice(1).sort((a, b) => a - b)[1]));
      } catch {
        if (!gone) setFailed(true);
      }
    })();
    return () => {
      gone = true;
      window.removeEventListener("resize", read);
    };
  }, []);

  async function tryMedia() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      s.getTracks().forEach((tr) => tr.stop());
      setMedia("ok");
    } catch {
      setMedia("no");
    }
  }

  const row = (mark: Mark, text: string, extra?: React.ReactNode) => (
    <li data-mark={mark}><span className="ready-mark" aria-hidden="true">{mark === "ok" ? "✓" : mark === "warn" ? "!" : "·"}</span><span>{text}</span>{extra}</li>
  );
  return (
    <ul className="ready" aria-live="polite">
      {row(fresh ? "ok" : "warn", t(fresh ? "show.p.dataFresh" : "show.p.dataUsed"))}
      {failed ? row("warn", t("show.p.netOff")) : ms === null ? row("wait", t("show.p.netWait")) : row(ms < 600 ? "ok" : "warn", t(ms < 600 ? "show.p.netOk" : "show.p.netSlow", { ms }))}
      {size && (size.w >= 1000 && size.h >= 560 ? row("ok", t("show.p.screenOk", size)) : row("warn", t("show.p.screenSmall")))}
      {row(media === "ok" ? "ok" : media === "no" ? "warn" : "wait", t(media === "ok" ? "show.p.mediaOk" : media === "no" ? "show.p.mediaNo" : "show.p.media"),
        media === "ask" && <button type="button" className="btn small" onClick={tryMedia}>{t("show.p.mediaTry")}</button>)}
      {row(ai ? "ok" : "wait", t(ai ? "show.p.aiOn" : "show.p.aiOff"))}
    </ul>
  );
}
