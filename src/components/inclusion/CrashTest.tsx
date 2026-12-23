"use client";

import Link from "next/link";
import { useState } from "react";
import { saveBoardAction } from "@/app/actions";
import { ActionForm } from "@/components/ActionForm";
import { Emoji } from "@/components/ui/Emoji";
import { I } from "@/components/ui/Icon";
import type { PortraitSummary } from "@/db/schema";
import {
  LONG_SIT_MIN, LONG_STAGE_MIN, MAX_BOARD_STEPS, MAX_STAGE_STEPS, MAX_STEP_MINUTES, STAGE_ICON, STAGE_KINDS,
  boardStepsToText, clampMinutes, crashTest, fixStage, hardFor, stagesToBoard, type CrashFinding, type CrashResult, type Stage, type StageKind,
} from "@/lib/domain";
import { useI18n } from "@/lib/i18n/client";

const EMPTY: Stage = { kind: "write", text: "", minutes: 5, steps: 1, warn: false };

/** The teacher lists the stages, runs the test, fixes what is red and runs again. Everything is counted in the browser. */
export function CrashTest({ classId, initial, portrait }: { classId: string; initial: Stage[]; portrait: PortraitSummary | null }) {
  const { t } = useI18n();
  const [stages, setStages] = useState<Stage[]>(initial.length ? initial : [{ ...EMPTY }]);
  const [first, setFirst] = useState<CrashResult | null>(null);
  const [ran, setRan] = useState(false);
  const result = crashTest(stages);
  const set = (i: number, patch: Partial<Stage>) => setStages((all) => all.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const named = (i: number) => stages[i].text || t("crash.stageN", { n: i + 1 });
  const run = () => {
    setRan(true);
    setFirst((f) => f ?? result);
  };
  /** What this class said about itself in the portrait, next to the rule it touches. */
  const inClass = (f: CrashFinding) => {
    const n = portrait && hardFor(portrait, f.rule);
    if (!portrait || n === null) return null;
    return n === "most" ? t(`crash.${f.rule}.most`) : t(`crash.${f.rule}.class`, { n, people: portrait.people });
  };
  const fixed = (f: CrashFinding) => fixStage(stages, f, t("crash.moveBreak"));

  return (
    <>
      <p className="muted">{t("crash.lead")}</p>
      {ran && (
        <section className="card" aria-live="polite" id="result">
          <div className="row between">
            <h2>{result.red ? t("crash.red", { n: result.red, total: result.minutes }) : t("crash.green")}</h2>
            {first && first.red > result.red && <span className="pill good num">{t("crash.was", { n: first.red })}</span>}
          </div>
          <Timeline stages={stages} result={result} />
          {result.findings.length > 0 && (
            <ul className="crash-list">
              {result.findings.map((f, k) => {
                const next = fixed(f);
                const canFix = JSON.stringify(next) !== JSON.stringify(stages);
                return (
                  <li key={`${f.rule}-${f.from}-${k}`}>
                    <span className="crash-when num">{f.to - f.from === 1 ? t("crash.minute", { n: f.to }) : t("crash.minutes", { from: f.from + 1, to: f.to })}</span>
                    <span className="stack" style={{ gap: 4 }}>
                      <b>{t(`crash.${f.rule}`, { stage: named(f.stage), long: LONG_STAGE_MIN, sit: LONG_SIT_MIN, steps: stages[f.stage].steps })}</b>
                      {inClass(f) && <span className="small crash-class">{inClass(f)}</span>}
                      <span className="small">{t(`crash.${f.rule}.fix`)}</span>
                    </span>
                    {canFix ? <button type="button" className="btn" data-show="crash-fix" onClick={() => setStages(next)}>{t("crash.fix")}</button> : <span className="muted small">{t("crash.noRoom", { max: MAX_BOARD_STEPS })}</span>}
                  </li>
                );
              })}
            </ul>
          )}
          {!portrait && result.findings.length > 0 && <p className="small">{t("crash.noPortrait")} <Link href={`/teacher/portrait?class=${classId}`}>{t("por.open")}</Link></p>}
          <p className="muted small">{t("crash.honest", { long: LONG_STAGE_MIN })}</p>
        </section>
      )}

      <section className="card">
        <h2>{t("crash.plan")}</h2>
        <div className="crash-rows">
          {stages.map((s, i) => (
            <fieldset key={i} className="crash-row">
              <legend className="sr-only">{t("crash.stageN", { n: i + 1 })}</legend>
              <label className="grow">{t("crash.what")}
                <input value={s.text} maxLength={80} onChange={(e) => set(i, { text: e.target.value })} />
              </label>
              <label>{t("crash.kind")}
                <select value={s.kind} onChange={(e) => set(i, { kind: e.target.value as StageKind })}>
                  {STAGE_KINDS.map((k) => <option key={k} value={k}>{t(`crash.kind.${k}`)}</option>)}
                </select>
              </label>
              <label>{t("crash.min")}
                <input type="number" min={1} max={MAX_STEP_MINUTES} value={s.minutes} onChange={(e) => set(i, { minutes: clampMinutes(Number(e.target.value)) })} />
              </label>
              <label>{t("crash.stepsLabel")}
                <select value={s.steps} onChange={(e) => set(i, { steps: Number(e.target.value) })}>
                  {Array.from({ length: MAX_STAGE_STEPS }, (_, k) => <option key={k} value={k + 1}>{k + 1}</option>)}
                </select>
              </label>
              {i < stages.length - 1 && (
                <label className="check">
                  <input type="checkbox" checked={s.warn} onChange={(e) => set(i, { warn: e.target.checked })} /> {t("crash.warn")}
                </label>
              )}
              <button type="button" className="btn quiet" disabled={stages.length === 1} aria-label={t("crash.removeN", { n: i + 1 })} onClick={() => setStages((all) => all.filter((_, k) => k !== i))}>×</button>
            </fieldset>
          ))}
        </div>
        <div className="row">
          <button type="button" className="btn primary" data-show="crash-run" onClick={run}><I name="crash" /> {t(ran ? "crash.again" : "crash.run")}</button>
          <button type="button" className="btn" disabled={stages.length >= MAX_BOARD_STEPS} onClick={() => setStages((all) => [...all, { ...EMPTY }])}>+ {t("crash.add")}</button>
          <ActionForm action={saveBoardAction}>
            <input type="hidden" name="classId" value={classId} />
            <input type="hidden" name="text" value={boardStepsToText(stagesToBoard(stages.map((s, i) => ({ ...s, text: named(i) }))))} />
            <button type="submit" className="btn">{t("crash.save")}</button>
          </ActionForm>
        </div>
      </section>
    </>
  );
}

/** Stages on top, and under them each minute of the lesson: red where at least one rule points. */
function Timeline({ stages, result }: { stages: Stage[]; result: CrashResult }) {
  const { t } = useI18n();
  return (
    <div className="crash-line" role="img" aria-label={t("crash.lineLabel", { n: result.red, total: result.minutes })}>
      <div className="crash-stages">
        {stages.map((s, i) => (
          <span key={i} className={s.kind} style={{ flex: `${s.minutes} 1 0` }}>
            <Emoji e={STAGE_ICON[s.kind]} />
            <span className="num">{s.minutes}</span>
          </span>
        ))}
      </div>
      <div className="crash-mins">
        {result.load.map((n, m) => <i key={m} data-load={Math.min(n, 2)} />)}
      </div>
      <div className="crash-scale muted small num">
        <span>0</span>
        <span>{t("board.min", { n: result.minutes })}</span>
      </div>
    </div>
  );
}
