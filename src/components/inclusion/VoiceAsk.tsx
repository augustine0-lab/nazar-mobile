"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { saveVoiceAction } from "@/app/actions";
import { SpeakButton } from "@/components/SpeakButton";
import { Emoji } from "@/components/ui/Emoji";
import type { VoiceAnswer } from "@/db/schema";
import { MAX_ASKS, VOICE_ASKS, VOICE_ICON, VOICE_LIST } from "@/lib/domain";
import { useI18n } from "@/lib/i18n/client";

interface Goal { id: string; text: string; promise: string | null }

/** One goal a screen, three answers; then what the adults should do. */
export function VoiceAsk({ studentId, planId, goals, initial }: { studentId: string; planId: string; goals: Goal[]; initial: string[] }) {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, VoiceAnswer>>({});
  const [asks, setAsks] = useState<string[]>(initial);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const goal = goals[step];
  const back = step > 0 && <button type="button" className="btn quiet" onClick={() => setStep(step - 1)}>← {t("por.back")}</button>;

  if (done)
    return (
      <section className="card now-card">
        <span className="pic" aria-hidden="true"><Emoji e="💬" /></span>
        <h2 className="now-title">{t("voice.done")}</h2>
        <p>{t("voice.doneLead")}</p>
        <Link className="btn primary now-go" href="/student">{t("voice.home")}</Link>
      </section>
    );

  if (goal)
    return (
      <section className="card now-card" key={goal.id}>
        <span className="eyebrow num">{t("voice.goalN", { n: step + 1, total: goals.length })}</span>
        <h2 className="now-title">{goal.text}</h2>
        {goal.promise && <p className="promise">{t("voice.promise", { text: goal.promise })}</p>}
        <SpeakButton text={goal.promise ? `${goal.text}. ${t("voice.promise", { text: goal.promise })}` : goal.text} />
        <div className="voice-pick">
          {VOICE_LIST.map((a) => (
            <button key={a} type="button" data-show={`voice-${a}`} aria-pressed={answers[goal.id] === a} onClick={() => { setAnswers({ ...answers, [goal.id]: a }); setStep(step + 1); }}>
              <span className="pic" aria-hidden="true"><Emoji e={VOICE_ICON[a]} /></span>
              <b>{t(`voice.${a}`)}</b>
            </button>
          ))}
        </div>
        {back}
      </section>
    );

  return (
    <section className="card now-card">
      <h2 className="now-title">{t("voice.askTitle")}</h2>
      <p className="muted">{t("voice.askMax", { max: MAX_ASKS })}</p>
      <div className="voice-pick two">
        {VOICE_ASKS.map((a) => {
          const on = asks.includes(a.key);
          return (
            <button key={a.key} type="button" data-show={`ask-${a.key}`} aria-pressed={on} disabled={!on && asks.length >= MAX_ASKS} onClick={() => setAsks(on ? asks.filter((k) => k !== a.key) : [...asks, a.key])}>
              <span className="pic" aria-hidden="true"><Emoji e={a.icon} /></span>
              <b>{t(`voice.ask.${a.key}`)}</b>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="btn primary now-go"
        data-show="voice-send"
        disabled={pending}
        onClick={() => {
          setError(null);
          start(async () => {
            const res = await saveVoiceAction({ studentId, planId, answers, asks });
            if (res?.error) setError(res.error);
            else setDone(true);
          });
        }}
      >
        {t("voice.send")}
      </button>
      {error && <p className="msg err" role="alert">{error}</p>}
      {back}
    </section>
  );
}
