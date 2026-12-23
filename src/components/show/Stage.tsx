"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Emoji } from "@/components/ui/Emoji";
import { BrandMark, Icon, type IconName } from "@/components/ui/Icon";
import { useI18n } from "@/lib/i18n/client";
import { CHAPTERS, routeSteps, say, type Beat, type Chapter, type Screen, type Step } from "@/lib/show/scenario";
import { apply, readState, type ShowCommand, type ShowState } from "@/lib/show/state";
import { frameName, GUEST, VIEW_HEADER, VIEW_PARAM } from "@/lib/show/view";
import type { FrameCall, FrameNews } from "./messages";
import { clock, postShow, useShowStream } from "./useShow";

interface Room { w: number; h: number }
interface Box { w: number; h: number; scale: number }
const GAP = 32;

/** How big each screen is: real pages keep their own width and are scaled, so the text is large on a projector. */
function boxes(screens: Screen[], room: Room): Box[] {
  const phoneScale = Math.min(1.8, Math.max(0.6, room.h / 640));
  const phone: Box = { w: 390, h: room.h / phoneScale, scale: phoneScale };
  const wide = (w: number): Box => {
    const scale = Math.min(2, Math.max(0.45, Math.min(w / 1040, room.h / 560)));
    return { w: w / scale, h: room.h / scale, scale };
  };
  const phones = screens.filter((s) => s.device === "phone").length;
  const left = room.w - phones * (phone.w * phone.scale + GAP);
  return screens.map((s) => (s.device === "phone" ? phone : wide(phones ? left : room.w)));
}

/**
 * The stage for the projector. One page that never reloads: the screens of the step are real Nazar pages, each opened
 * by its own person, and one button («Дальше», the clicker or a phone) does the next thing in them.
 */
export function Stage({ code, initial, remoteQr, remoteUrl, tryQr, tryUrl }: { code: string; initial: ShowState; remoteQr: string; remoteUrl: string; tryQr: string; tryUrl: string }) {
  const { t, lang } = useI18n();
  const [state, setState] = useState(initial);
  const ref = useRef(state);
  const [remotes, setRemotes] = useState(0);
  const [panel, setPanel] = useState<"phone" | "steps" | "reset" | null>(null);
  const [missed, setMissed] = useState(false);
  const [pulse, setPulse] = useState({ step: "", n: 0 });
  const [data, setData] = useState<{ n: number; by: string | null }>({ n: 0, by: null });
  const [skew, setSkew] = useState(0);
  const sending = useRef(0);
  const latest = useRef<{ hello: () => Promise<void>; reopen: () => void }>({ hello: async () => undefined, reopen: () => undefined });
  const keep = `nazar.show.${code}`;

  const put = useCallback((s: ShowState) => {
    ref.current = s;
    setState(s);
    try {
      sessionStorage.setItem(keep, JSON.stringify(s));
    } catch {
      /* the show goes on without it */
    }
  }, [keep]);

  // The stage changes its own state at once and tells the server after, so a slow network never holds the speaker.
  const run = useCallback((c: ShowCommand) => {
    setMissed(false);
    const next = apply(ref.current, c, Date.now() + skew);
    if (next === ref.current) return;
    put(next);
    sending.current++;
    void postShow({ code, cmd: "set", state: next }).then((res) => {
      sending.current--;
      if (res.status === 404) void latest.current.hello();
    });
  }, [code, put, skew]);

  const hello = useCallback(async () => {
    let own: ShowState | null = null;
    try {
      own = readState(JSON.parse(sessionStorage.getItem(keep) ?? "null"));
    } catch {
      /* nothing kept */
    }
    const res = await postShow({ code, cmd: "hello", state: own ?? ref.current });
    // The server was restarted and the demo school may be new: the screens of this step open again.
    if (res.restored) {
      run({ cmd: "again" });
      latest.current.reopen();
    }
  }, [code, keep, run]);

  const [link, reopen] = useShowStream(code, "stage", (m) => {
    if (m.type === "data") {
      setData((d) => ({ n: d.n + 1, by: m.by }));
      return;
    }
    setRemotes(m.remotes);
    setSkew(m.now - Date.now());
    if (!sending.current) put(m.state);
  }, hello);
  latest.current = { hello, reopen };

  useEffect(() => {
    const id = setInterval(() => void hello(), 20_000);
    return () => clearInterval(id);
  }, [hello]);

  async function reset() {
    setPanel(null);
    const res = await postShow({ code, cmd: "reset" });
    if (res.state) put(res.state);
  }

  const steps = useMemo(() => routeSteps(state.route), [state.route]);
  const step = steps[state.step];
  const next = steps[state.step + 1] as Step | undefined;

  /* ---------- keys and the clicker ---------- */
  const full = useCallback(() => {
    (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch(() => undefined);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") return setPanel(null);
      if (e.key === "PageDown" || e.key === "ArrowRight") run({ cmd: "forward" });
      else if (e.key === "PageUp" || e.key === "ArrowLeft") run({ cmd: "back" });
      else if (/^[fа]$/i.test(e.key)) full();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, full]);

  /* ---------- the bar goes away when nobody touches the mouse in full screen ---------- */
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(Boolean(document.fullscreenElement)), 3500);
    };
    wake();
    window.addEventListener("mousemove", wake);
    document.addEventListener("fullscreenchange", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousemove", wake);
      document.removeEventListener("fullscreenchange", wake);
    };
  }, []);

  /* ---------- the room for the screens ---------- */
  const [room, setRoom] = useState<Room>({ w: 0, h: 0 });
  const watch = useRef<ResizeObserver | null>(null);
  const area = useCallback((el: HTMLDivElement | null) => {
    watch.current?.disconnect();
    if (!el) return;
    watch.current = new ResizeObserver(([e]) => setRoom({ w: e.contentRect.width, h: e.contentRect.height }));
    watch.current.observe(el);
  }, []);

  const [settled, setSettled] = useState("");
  const settledKey = `${step.id}-${state.run}-${state.beat}`;

  /* ---------- the show by itself ---------- */
  useEffect(() => {
    if (!state.auto) return;
    if (step.kind === "screens" && settled !== settledKey) return;
    const pause = Math.max(4, Math.min(12, step.sec / (step.beats.length + 1) / 2)) * 1000;
    const id = setTimeout(() => run({ cmd: "forward" }), pause);
    return () => clearTimeout(id);
  }, [state.auto, settled, settledKey, step, run]);

  const beat = step.beats[state.beat] as Beat | undefined;
  const forward = beat ? say(beat.label, lang) : next ? (state.step === 0 ? t("show.begin") : say(next.title, lang)) : t("show.finish");
  const solo = step.screens.length === 1 && step.screens[0].device === "phone";
  // The next step opens behind the current one, so the change is instant. Title and end have no screens.
  const mounted = [step, next].filter((s): s is Step => Boolean(s && s.kind === "screens"));

  return (
    <div className="stage" data-idle={idle ? "" : undefined} data-settled={step.kind !== "screens" || settled === settledKey ? "" : undefined}>
      <header className="stage-head">
        <span className="stage-brand"><BrandMark size={26} /> Nazar</span>
        <ol className="stage-chapters">
          {(Object.keys(CHAPTERS) as Chapter[]).map((c) => {
            const first = steps.findIndex((s) => s.chapter === c);
            if (first < 0) return null;
            const now = step.chapter === c;
            return <li key={c} aria-current={now ? "step" : undefined} data-past={!now && state.step > first ? "" : undefined}>{say(CHAPTERS[c], lang)}</li>;
          })}
        </ol>
        <span className="stage-live">{t("show.live")}</span>
      </header>

      {step.kind === "screens" && !solo && <h1 className="stage-title" key={step.id}>{say(step.title, lang)}</h1>}

      <div className="stage-area" ref={area}>
        {step.kind === "title" && (
          <section className="stage-cover">
            <h1>{say(step.title, lang)}</h1>
            <ul>
              {([["🧒", "role.STUDENT"], ["👩‍🏫", "role.TEACHER"], ["👩", "role.PARENT"], ["🧑‍⚕️", "role.PSYCHOLOGIST"]] as const).map(([e, k]) => (
                <li key={k}><span aria-hidden="true"><Emoji e={e} /></span>{t(k)}</li>
              ))}
            </ul>
            <button type="button" className="stage-go" onClick={() => run({ cmd: "forward" })}><Icon name="play" /> {t("show.begin")}</button>
          </section>
        )}
        {step.kind === "end" && (
          <section className="stage-cover end">
            <h1>{say(step.title, lang)}</h1>
            <div className="stage-try">
              <div className="stage-qr" role="img" aria-label={t("show.tryQr")} dangerouslySetInnerHTML={{ __html: tryQr }} />
              <div><b>{t("show.tryTitle")}</b><span>{tryUrl}</span></div>
            </div>
          </section>
        )}
        {room.h > 0 && mounted.map((s) => (
          <StepScreens
            key={`${s.id}-${state.run}`}
            code={code}
            step={s}
            active={s === step}
            beat={s === step ? state.beat : 0}
            extra={s === step ? state.extra : null}
            room={room}
            data={data}
            onKey={(k) => run({ cmd: k === "PageDown" ? "forward" : "back" })}
            onSettled={setSettled}
            settledPrefix={`${s.id}-${state.run}`}
            onMissed={() => setMissed(true)}
            onData={() => setPulse((p) => ({ step: s.id, n: p.n + 1 }))}
            pulse={pulse.step === s.id ? pulse.n : 0}
          />
        ))}
      </div>

      {(missed || link === "off" || link === "gone") && <p className="stage-note" role="status">{missed ? t("show.missed") : t("show.offline")}</p>}

      <footer className="stage-bar">
        <Tool icon="back" label={t("show.back")} onClick={() => run({ cmd: "back" })} disabled={state.step === 0 && state.beat === 0} />
        <button type="button" className="stage-next" onClick={() => run({ cmd: "forward" })} disabled={!beat && !next}>
          <span>{t("show.forward")}</span><b>{forward}</b>
        </button>
        {step.extras.map((e) => <button key={e.id} type="button" className="stage-extra" onClick={() => run({ cmd: "extra", id: e.id })}>{say(e.label, lang)}</button>)}
        <span className="stage-gap" />
        <Timer startedAt={state.startedAt} skew={skew} />
        <Tool icon="again" label={t("show.again")} onClick={() => run({ cmd: "again" })} />
        <Tool icon="auto" label={t("show.autoHint")} pressed={state.auto} onClick={() => run({ cmd: "auto", on: !state.auto })} />
        <Tool icon="steps" label={t("show.steps")} pressed={panel === "steps"} onClick={() => setPanel(panel === "steps" ? null : "steps")} />
        <Tool icon="phone" label={t("show.phoneTitle")} pressed={panel === "phone"} badge={remotes} onClick={() => setPanel(panel === "phone" ? null : "phone")} />
        <Tool icon="fullscreen" label={t("show.full")} onClick={full} />
        <Link href="/demo" className="stage-tool" aria-label={t("show.exit")} title={t("show.exit")}><Icon name="logout" /></Link>
      </footer>

      {panel && (
        <div className="stage-veil" role="presentation" onClick={(e) => e.target === e.currentTarget && setPanel(null)}>
          <section className="stage-panel" role="dialog" aria-modal="true" aria-label={t(panel === "phone" ? "show.phoneTitle" : panel === "reset" ? "show.reset" : "show.steps")}>
            {panel === "phone" && (
              <>
                <h2>{t("show.phoneTitle")}</h2>
                <div className="stage-qr" role="img" aria-label={t("show.phoneQr")} dangerouslySetInnerHTML={{ __html: remoteQr }} />
                <p>{t("show.phoneLead")}</p>
                <p className="stage-url">{remoteUrl}</p>
                <p><b>{t("show.phonesOn", { n: remotes })}</b></p>
              </>
            )}
            {panel === "steps" && (
              <>
                <h2>{t("show.steps")}</h2>
                <ol className="stage-steps">
                  {steps.map((s, i) => (
                    <li key={s.id}>
                      <button type="button" aria-current={i === state.step ? "step" : undefined} onClick={() => { setPanel(null); run({ cmd: "goto", step: i }); }}>
                        <span className="num">{i + 1}</span> {say(s.title, lang)}
                      </button>
                    </li>
                  ))}
                </ol>
                <p className="stage-small">{t("show.keys")}</p>
                <button type="button" className="btn" onClick={() => setPanel("reset")} title={t("show.resetHint")}>↺ {t("show.reset")}</button>
              </>
            )}
            {panel === "reset" && (
              <>
                <h2>{t("show.reset")}</h2>
                <p>{t("show.resetAsk")}</p>
                <button type="button" className="btn primary" onClick={reset}>{t("show.resetYes")}</button>
              </>
            )}
            <button type="button" className="btn quiet" onClick={() => setPanel(null)}>{t("show.close")}</button>
          </section>
        </div>
      )}
    </div>
  );
}

const TOOL_ICON: Record<string, IconName> = { back: "back", again: "again", auto: "play", steps: "list", phone: "phone", fullscreen: "fullscreen" };
function Tool({ icon, label, onClick, pressed, disabled, badge }: { icon: string; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean; badge?: number }) {
  return (
    <button type="button" className="stage-tool" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      <Icon name={TOOL_ICON[icon]} />
      {Boolean(badge) && <span className="stage-badge num">{badge}</span>}
    </button>
  );
}

function Timer({ startedAt, skew }: { startedAt: number | null; skew: number }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (startedAt === null) return;
    const tick = () => setNow(Date.now() + skew);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startedAt, skew]);
  return startedAt === null || !now ? null : <span className="stage-time num" role="timer">{clock(now - startedAt)}</span>;
}

/** The screens of one step: they open once, then get the beats one after another. */
function StepScreens({ code, step, active, beat, extra, room, data, onKey, onSettled, settledPrefix, onMissed, onData, pulse }: {
  code: string;
  step: Step;
  active: boolean;
  beat: number;
  extra: ShowState["extra"];
  room: Room;
  data: { n: number; by: string | null };
  onKey: (k: "PageDown" | "PageUp") => void;
  onSettled: (key: string) => void;
  settledPrefix: string;
  onMissed: () => void;
  onData: () => void;
  pulse: number;
}) {
  const { lang, t } = useI18n();
  const frames = useRef<(HTMLIFrameElement | null)[]>([]);
  const [ready, setReady] = useState<boolean[]>(() => step.screens.map(() => false));
  const waiting = useRef(new Map<string, (ok: boolean) => void>());
  const played = useRef(0);
  const shown = useRef(false);
  // An extra asked for before a reload is not repeated: it may be the camera.
  const extraDone = useRef(extra?.n ?? 0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const calls = useRef({ onKey, onSettled, onMissed, onData });
  calls.current = { onKey, onSettled, onMissed, onData };
  const size = boxes(step.screens, room);
  const allReady = ready.every(Boolean);

  const send = (i: number, m: FrameCall) => frames.current[i]?.contentWindow?.postMessage(m, window.location.origin);
  const ask = useCallback((i: number, acts: Beat["acts"]) => new Promise<boolean>((resolve) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => { waiting.current.delete(id); resolve(false); }, 45_000);
    waiting.current.set(id, (ok) => { clearTimeout(timer); resolve(ok); });
    send(i, { nz: "acts", id, acts });
  }), []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const i = frames.current.findIndex((f) => f && f.contentWindow === e.source);
      const m = e.data as FrameNews;
      if (i < 0 || !m?.nz) return;
      if (m.nz === "ready") setReady((r) => r.map((x, k) => (k === i ? true : x)));
      if (m.nz === "key") calls.current.onKey(m.key);
      if (m.nz === "done") {
        waiting.current.get(m.id)?.(m.ok);
        waiting.current.delete(m.id);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // The light goes on when the step is on the stage, not while it waits behind it.
  useEffect(() => {
    if (!active || !allReady) return;
    if (!shown.current) {
      shown.current = true;
      queue.current = queue.current.then(async () => {
        await Promise.all(step.screens.map((s, i) => (s.show ? ask(i, [{ do: "show", at: s.show }]) : true)));
        if (played.current === 0) calls.current.onSettled(`${settledPrefix}-0`);
      });
    }
    while (played.current < beat) {
      const n = played.current++;
      const b = step.beats[n];
      queue.current = queue.current.then(async () => {
        if (!(await ask(b.screen ?? 0, b.acts))) calls.current.onMissed();
        calls.current.onSettled(`${settledPrefix}-${n + 1}`);
      });
    }
    if (extra && extra.n !== extraDone.current) {
      extraDone.current = extra.n;
      const b = step.extras.find((x) => x.id === extra.id);
      if (b) queue.current = queue.current.then(async () => { if (!(await ask(b.screen ?? 0, b.acts))) calls.current.onMissed(); });
    }
  }, [active, allReady, beat, extra, step, ask, settledPrefix]);

  // Something was saved on another screen: these pages show it at once, and a phone shows its new message.
  const [note, setNote] = useState<{ i: number; text: string; n: number } | null>(null);
  const seen = useRef(0);
  const opened = useRef(Date.now());
  useEffect(() => {
    if (data.n === seen.current || !data.n) return;
    seen.current = data.n;
    step.screens.forEach((s, i) => {
      if (!ready[i] || (s.as ?? GUEST) === data.by) return;
      send(i, { nz: "refresh" });
      if (!active) return;
      calls.current.onData();
      if (s.device !== "phone" || !s.as) return;
      fetch(`/api/notifications?since=${opened.current}`, { headers: { [VIEW_HEADER]: s.as }, cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ items: { text: string; at: number }[] }>) : null))
        .then((r) => {
          const last = r?.items.reduce((a, b) => (b.at > a.at ? b : a), r.items[0]);
          if (!last) return;
          opened.current = last.at;
          setNote((x) => ({ i, text: last.text, n: (x?.n ?? 0) + 1 }));
        })
        .catch(() => undefined);
    });
  }, [data, active, ready, step]);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 7000);
    return () => clearTimeout(id);
  }, [note]);

  const solo = step.screens.length === 1 && step.screens[0].device === "phone";
  return (
    <div className="stage-step" data-active={active ? "" : undefined} data-solo={solo ? "" : undefined} aria-hidden={!active} inert={!active}>
      {solo && active && <h1 className="stage-title">{say(step.title, lang)}</h1>}
      {step.screens.map((s, i) => (
        <figure key={i} className={`stage-screen ${s.device}`} style={{ width: size[i].w * size[i].scale, height: size[i].h * size[i].scale }}>
          <figcaption>{say(s.who, lang)}</figcaption>
          <div className="stage-glass" data-ready={ready[i] ? "" : undefined}>
            <iframe
              ref={(el) => { frames.current[i] = el; }}
              name={frameName(s.as ?? GUEST)}
              src={`/demo/go?${VIEW_PARAM}=${s.as ?? GUEST}&show=${code}&step=${step.id}&f=${i}`}
              title={say(s.who, lang)}
              allow="camera; microphone; fullscreen; autoplay"
              style={{ width: size[i].w, height: size[i].h, transform: `scale(${size[i].scale})` }}
            />
            {!ready[i] && <span className="stage-wait">{t("show.opening")}</span>}
            {note?.i === i && <div className="stage-push" key={note.n} role="status"><BrandMark size={28} /><span><b>Nazar</b>{note.text}</span></div>}
          </div>
          {i > 0 && pulse > 0 && active && <span className="stage-pulse" key={pulse} aria-hidden="true" />}
        </figure>
      ))}
    </div>
  );
}
