"use client";

import { useEffect, useState } from "react";
import { takeSupportAction } from "@/app/actions";
import { Emoji } from "@/components/ui/Emoji";
import { SpeakButton } from "@/components/SpeakButton";
import { SHELF_SUPPORTS, type ShelfSupport } from "@/lib/domain";
import { useI18n } from "@/lib/i18n/client";

/** Seconds of the supports that are about time. */
const SECONDS: Partial<Record<ShelfSupport, number>> = { minute: 60, move: 40 };

/** Five supports; a tap gives the help at once, and only the count goes to the teacher. */
export function ShelfPupil({ code }: { code: string }) {
  const { t } = useI18n();
  const [taken, setTaken] = useState<ShelfSupport | null>(null);
  const [failed, setFailed] = useState(false);

  async function take(key: ShelfSupport) {
    // The help opens even if the network is slow: the child should not wait for a counter.
    setTaken(key);
    const res = await takeSupportAction(code, key).catch(() => null);
    setFailed(!res?.ok);
  }

  if (!taken)
    return (
      <>
        <h1>{t("shelf.pick")}</h1>
        <p className="muted">{t("shelf.pickLead")}</p>
        <div className="shelf-picks">
          {SHELF_SUPPORTS.map((s) => (
            <button key={s.key} type="button" onClick={() => take(s.key)}>
              <span className="pic" aria-hidden="true"><Emoji e={s.icon} /></span>
              <b>{t(`shelf.${s.key}`)}</b>
            </button>
          ))}
        </div>
      </>
    );

  const steps = [t(`shelf.${taken}.1`), t(`shelf.${taken}.2`), t(`shelf.${taken}.3`)];
  return (
    <section className="card shelf-help" key={taken}>
      <span className="pic" aria-hidden="true"><Emoji e={SHELF_SUPPORTS.find((s) => s.key === taken)!.icon} /></span>
      <h1>{t(`shelf.${taken}`)}</h1>
      {SECONDS[taken] && <Countdown seconds={SECONDS[taken]!} />}
      <Steps steps={steps} />
      <div className="row">
        <button type="button" className="btn primary" onClick={() => setTaken(null)}>{t("shelf.back")}</button>
        <SpeakButton text={steps.join(" ")} />
      </div>
      {failed && <p className="muted small" role="status">{t("shelf.notCounted")}</p>}
    </section>
  );
}

/** Three short steps; the child ticks them on the way. */
function Steps({ steps }: { steps: string[] }) {
  const [done, setDone] = useState(0);
  return (
    <div className="steps">
      {steps.map((s, i) => (
        <button key={i} type="button" className={`step ${i < done ? "done" : i === done ? "current" : ""}`} aria-pressed={i < done} onClick={() => setDone(i < done ? i : i + 1)}>
          <span className="box" aria-hidden="true">{i < done ? "✓" : ""}</span>
          <span>{s}</span>
        </button>
      ))}
    </div>
  );
}

function Countdown({ seconds }: { seconds: number }) {
  const { t } = useI18n();
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    // Counted from the clock, so a sleeping phone does not stretch the minute.
    const end = Date.now() + seconds * 1000;
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      if (!s) clearInterval(id);
    }, 250);
    return () => clearInterval(id);
  }, [seconds]);
  return (
    <div className="stack" role="timer" style={{ gap: 6, width: "100%" }}>
      <b className="big num">{left || t("shelf.timeUp")}</b>
      <div className="bar" aria-hidden="true"><i style={{ width: `${(left / seconds) * 100}%` }} /></div>
    </div>
  );
}
