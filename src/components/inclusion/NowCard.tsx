"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { setBagDoneAction, setScheduleDoneAction } from "@/app/actions";
import { MoodPicker } from "@/components/MoodPicker";
import { SpeakButton } from "@/components/SpeakButton";
import { Emoji } from "@/components/ui/Emoji";
import type { NowKind } from "@/lib/domain";
import { useI18n } from "@/lib/i18n/client";
import { triggerHaptic } from "@/lib/native-bridge";

interface Item { id: string; icon: string; title: string }
export interface NowData {
  mood: { studentId: string; slot: "MORNING" | "AFTER_SCHOOL"; initial: number | null };
  /** The next thing in the schedule, and how many are left with it. */
  schedule: (Item & { time: string; left: number }) | null;
  bag: (Item & { left: number }) | null;
  homework: { id: string; subject: string; step: string; stepNo: number; steps: number } | null;
}

/** «Один экран, одно дело»: only what the child does now, with one big button. */
export function NowCard({ kind, data }: { kind: NowKind; data: NowData }) {
  const { t } = useI18n();
  // After the mood is noted the page already knows the next thing, but the child first sees the answer to the mood.
  const [shown, setShown] = useState(kind);
  const held = shown === "mood" && kind !== "mood";
  const now = held ? "mood" : kind;
  if (!held && shown !== kind) setShown(kind);

  return (
    <section className="card now-card" data-now={now} aria-label={t("now.label")}>
      <span className="eyebrow">{t("now.eyebrow")}</span>
      {now === "mood" && (
        <>
          <h2 className="now-title">{t("mood.title")}</h2>
          <MoodPicker key={data.mood.slot} {...data.mood} />
          {held && <button type="button" className="btn primary now-go" onClick={() => setShown(kind)}>{t("now.next")}</button>}
        </>
      )}
      {now === "schedule" && data.schedule && (
        <OneItem key={data.schedule.id} item={data.schedule} lead={data.schedule.time} button={t("now.done")} left={data.schedule.left} onDone={() => setScheduleDoneAction(data.schedule!.id, true)} />
      )}
      {now === "bag" && data.bag && (
        <OneItem key={data.bag.id} item={data.bag} lead={t("now.bag")} button={t("now.packed")} left={data.bag.left} onDone={() => setBagDoneAction(data.bag!.id, true)} />
      )}
      {now === "homework" && data.homework && (
        <>
          <span className="pic" aria-hidden="true"><Emoji e="📘" /></span>
          <span className="muted">{t("now.hw", { subject: data.homework.subject, n: data.homework.stepNo, total: data.homework.steps })}</span>
          <h2 className="now-title">{data.homework.step}</h2>
          <Link className="btn primary now-go" href={`/student/homework/${data.homework.id}`}>{t("now.start")}</Link>
          <SpeakButton text={data.homework.step} />
        </>
      )}
      {now === "plan" && (
        <>
          <span className="pic" aria-hidden="true"><Emoji e="💬" /></span>
          <h2 className="now-title">{t("voice.now")}</h2>
          <p className="muted">{t("voice.lead")}</p>
          <Link className="btn primary now-go" href="/student/plan">{t("voice.nowGo")}</Link>
        </>
      )}
      {now === "rest" && (
        <>
          <span className="pic" aria-hidden="true"><Emoji e="🌟" /></span>
          <h2 className="now-title">{t("now.rest")}</h2>
          <p className="muted">{t("now.restLead")}</p>
        </>
      )}
    </section>
  );
}

function OneItem({ item, lead, button, left, onDone }: { item: Item; lead: string; button: string; left: number; onDone: () => Promise<{ error?: string } | null> }) {
  const { t } = useI18n();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <span className="pic" aria-hidden="true"><Emoji e={item.icon} /></span>
      <span className="muted num">{lead}</span>
      <h2 className="now-title">{item.title}</h2>
      <button
        type="button"
        className="btn primary now-go"
        disabled={pending}
        onClick={() => {
          triggerHaptic("light");
          setError(null);
          start(async () => setError((await onDone())?.error ?? null));
        }}
      >
        {button}
      </button>
      {left > 1 && <span className="muted small num">{t("now.left", { n: left - 1 })}</span>}
      {error && <p className="msg err" role="alert">{error}</p>}
    </>
  );
}
