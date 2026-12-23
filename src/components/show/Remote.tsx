"use client";

import { useEffect, useRef, useState } from "react";
import { I } from "@/components/ui/Icon";
import { translate, type Lang, type MsgKey, type Params } from "@/lib/i18n";
import { routeSteps, say } from "@/lib/show/scenario";
import { plannedBefore, type ShowState } from "@/lib/show/state";
import { clock, useCommand, useShowStream } from "./useShow";

/** The show in the speaker's hand: what to say, what the next tap does, and how the time goes. */
export function Remote({ code, initial, lang, texts }: { code: string; initial: ShowState | null; lang: Lang; texts: Record<string, string> }) {
  const t = (key: MsgKey, params?: Params) => {
    const text = texts[key] ?? translate(lang, key);
    return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text;
  };
  const [state, setState] = useState(initial);
  const [stage, setStage] = useState(true);
  const [skew, setSkew] = useState(0);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState(false);
  const send = useCommand(code);
  const [link, reopen] = useShowStream(code, "remote", (m) => {
    if (m.type !== "state") return;
    setState(m.state);
    setStage(m.stage);
    setSkew(m.now - Date.now());
  });

  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now() + skew);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [skew]);

  // The phone of a speaker must not go dark in the middle of a sentence.
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      lock = await (navigator as { wakeLock?: { request(k: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").catch(() => null) ?? null;
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      document.removeEventListener("visibilitychange", hold);
      void lock?.release().catch(() => undefined);
    };
  }, []);

  const steps = state ? routeSteps(state.route) : [];
  const step = state ? steps[state.step] : undefined;
  const next = state ? steps[state.step + 1] : undefined;

  // A new speaker: the phone gives a short buzz, so the handover is not missed.
  const speaker = useRef(step?.speaker);
  useEffect(() => {
    if (step?.speaker && speaker.current && step.speaker !== speaker.current) navigator.vibrate?.([120, 80, 120]);
    speaker.current = step?.speaker ?? speaker.current;
  }, [step?.speaker]);

  if (!state || !step || link === "gone")
    return (
      <main className="remote">
        <section className="remote-say"><h1>{t("show.r.gone")}</h1><p>{t("show.r.goneLead")}</p></section>
      </main>
    );

  async function tap(c: Parameters<typeof send>[0]) {
    setBusy(true);
    const res = await send(c);
    if (res.state) setState(res.state);
    else if (res.status === 404) reopen();
    setBusy(false);
  }

  const beat = step.beats[state.beat];
  const spent = state.startedAt !== null && now ? now - state.startedAt : 0;
  const planned = plannedBefore(state.route, state.step + 1) - steps[0].sec;
  const handover = next?.speaker && step.speaker && next.speaker !== step.speaker && !beat ? next.speaker : null;

  return (
    <main className="remote">
      <header className="remote-head">
        <span className="remote-dot" data-on={link === "on" && stage ? "" : undefined} aria-hidden="true" />
        <span className="num">{t("show.stepOf", { n: state.step + 1, total: steps.length })}</span>
        <span className="remote-time num" data-late={spent / 1000 > planned + 30 ? "" : undefined} aria-label={t("show.r.time")}>{clock(spent)}</span>
        <span className="muted small num">{t("show.r.plan", { t: clock(Math.max(0, planned) * 1000) })}</span>
      </header>
      {(link === "off" || !stage) && <p className="msg err" role="status">{t(link === "off" ? "show.offline" : "show.r.wait")}</p>}

      <section className="remote-say" key={step.id}>
        {step.speaker && (
          <p className="eyebrow">{t("show.r.speaker", { n: step.speaker })}{step.slide ? ` · ${t("show.r.slide", { n: step.slide })}` : ""}</p>
        )}
        <h1>{say(step.title, lang)}</h1>
        <p className="remote-words">{say(step.say, lang)}</p>
        {step.tip && <p className="remote-tip">{say(step.tip, lang)}</p>}
      </section>

      {step.beats.length > 0 && (
        <ol className="remote-beats">
          {step.beats.map((b, i) => (
            <li key={b.id} data-done={i < state.beat ? "" : undefined} aria-current={i === state.beat ? "step" : undefined}>{say(b.label, lang)}</li>
          ))}
        </ol>
      )}

      {step.extras.length > 0 && (
        <div className="remote-extras">
          <span className="muted small">{t("show.r.extras")}</span>
          {step.extras.map((e) => <button key={e.id} type="button" className="btn" disabled={busy} onClick={() => tap({ cmd: "extra", id: e.id })}>{say(e.label, lang)}</button>)}
        </div>
      )}

      <details className="remote-list" open={list} onToggle={(e) => setList(e.currentTarget.open)}>
        <summary>{t("show.steps")}</summary>
        <ol>
          {steps.map((s, i) => (
            <li key={s.id}>
              <button type="button" aria-current={i === state.step ? "step" : undefined} onClick={() => { setList(false); void tap({ cmd: "goto", step: i }); }}>
                <span className="num">{i + 1}</span> {say(s.title, lang)}
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="btn quiet" onClick={() => tap({ cmd: "clock" })}>{t("show.r.clock")}</button>
      </details>

      <footer className="remote-bar">
        {handover && <p className="remote-hand">{t("show.r.handover", { n: handover })}</p>}
        <div>
          <button type="button" className="btn remote-back" disabled={busy || (state.step === 0 && state.beat === 0)} aria-label={t("show.back")} onClick={() => tap({ cmd: "back" })}><I name="back" /></button>
          <button type="button" className="btn primary remote-next" disabled={busy || (!beat && !next)} onClick={() => tap({ cmd: "forward" })}>
            <span>{t("show.forward")}</span>
            <b>{beat ? say(beat.label, lang) : next ? say(next.title, lang) : t("show.finish")}</b>
          </button>
        </div>
      </footer>
    </main>
  );
}
