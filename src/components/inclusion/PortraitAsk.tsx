"use client";

import { useState } from "react";
import { answerPortraitAction } from "@/app/actions";
import { Emoji } from "@/components/ui/Emoji";
import { PORTRAIT_QUESTIONS } from "@/lib/domain";
import { useI18n } from "@/lib/i18n/client";

/** One question a screen, two big answers, and at the end the person's own set, which only they see. */
export function PortraitAsk({ code }: { code: string }) {
  const { t } = useI18n();
  const [answers, setAnswers] = useState("");
  const [sent, setSent] = useState<"sending" | "ok" | "failed" | null>(null);
  const q = PORTRAIT_QUESTIONS[answers.length];

  async function send(all: string) {
    setSent("sending");
    const res = await answerPortraitAction(code, all).catch(() => null);
    setSent(res?.ok ? "ok" : "failed");
  }
  function pick(side: "a" | "b") {
    const all = answers + side;
    setAnswers(all);
    if (all.length === PORTRAIT_QUESTIONS.length) void send(all);
  }

  if (q)
    return (
      <>
        <span className="eyebrow num">{t("por.qN", { n: answers.length + 1, total: PORTRAIT_QUESTIONS.length })}</span>
        <h1>{t("por.q")}</h1>
        <div className="por-pick" key={q.key}>
          {(["a", "b"] as const).map((side) => (
            <button key={side} type="button" onClick={() => pick(side)}>
              <span className="pic" aria-hidden="true"><Emoji e={q[side]} /></span>
              <b>{t(`por.${q.key}.${side}`)}</b>
            </button>
          ))}
        </div>
        {answers && <button type="button" className="btn quiet" onClick={() => setAnswers(answers.slice(0, -1))}>← {t("por.back")}</button>}
        <p className="muted small">{t("por.today")}</p>
      </>
    );

  return (
    <section className="card">
      <h1>{t("por.mine")}</h1>
      <ul className="por-mine">
        {PORTRAIT_QUESTIONS.map((x, i) => {
          const side = answers[i] as "a" | "b";
          return <li key={x.key}><Emoji e={x[side]} /> {t(`por.${x.key}.${side}`)}</li>;
        })}
      </ul>
      {sent === "ok" && <p className="msg ok" role="status">{t("por.sent")}</p>}
      {sent === "failed" && (
        <>
          <p className="msg err" role="alert">{t("por.notSent")}</p>
          <button type="button" className="btn primary" onClick={() => send(answers)}>{t("por.retry")}</button>
        </>
      )}
      <button type="button" className="btn quiet" disabled={sent === "sending"} onClick={() => { setAnswers(""); setSent(null); }}>{t("por.redo")}</button>
    </section>
  );
}
