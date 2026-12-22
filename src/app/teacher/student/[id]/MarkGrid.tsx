"use client";

import { useOptimistic, useState, useTransition } from "react";
import { explainMarkAction, setMarkAction } from "@/app/actions";
import { Emoji } from "@/components/ui/Emoji";
import type { Barrier } from "@/db/schema";
import { BARRIER_ICON, BARRIER_LIST } from "@/lib/domain";
import { useI18n } from "@/lib/i18n/client";
import { triggerHaptic } from "@/lib/native-bridge";
import { VoiceMarks } from "@/components/ai/VoiceMarks";

type Value = "YES" | "NO" | "NA";
type Why = { supportGiven?: boolean | null; barrier?: Barrier | null };
type Mark = { goalId: string; lessonNo: number; value: Value } & Why;

const CLS: Record<Value, string> = { YES: "yes", NO: "no", NA: "na" };

export function MarkGrid(props: {
  studentId: string;
  date: string;
  bell: string[];
  goals: { id: string; text: string; promise: string | null }[];
  /** Supports from the child's plan, named after a «нет» when the goal has no promise of its own. */
  supports: string[];
  initialMarks: Mark[];
  initialLesson: number;
  /** Show «Отметить голосом» (the school and the parent allowed AI help). */
  ai?: boolean;
}) {
  const { t } = useI18n();
  const label: Record<Value, string> = { YES: t("common.yes"), NO: t("common.no"), NA: "—" };
  const [lesson, setLesson] = useState(props.initialLesson);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [marks, apply] = useOptimistic(props.initialMarks, (state: Mark[], next: { goalId: string; lessonNo: number; value: Value | null } & Why) => {
    const rest = state.filter((m) => !(m.goalId === next.goalId && m.lessonNo === next.lessonNo));
    return next.value ? [...rest, { ...next, value: next.value }] : rest;
  });

  const markOf = (goalId: string, lessonNo: number) => marks.find((m) => m.goalId === goalId && m.lessonNo === lessonNo);
  const valueOf = (goalId: string, lessonNo: number) => markOf(goalId, lessonNo)?.value ?? null;
  const lessonDone = (n: number) => props.goals.every((g) => valueOf(g.id, n) !== null);

  function set(goalId: string, value: Value) {
    // A second tap on the same answer clears it, so mistakes are fixed without a dialog.
    triggerHaptic("light");
    const next = valueOf(goalId, lesson) === value ? null : value;
    setError(null);
    start(async () => {
      apply({ goalId, lessonNo: lesson, value: next });
      const res = await setMarkAction({ studentId: props.studentId, goalId, date: props.date, lessonNo: lesson, value: next });
      if (res?.error) setError(res.error);
      else {
        // With a «нет» in the lesson the grid stays here, so the two questions under it can be answered.
        const after = props.goals.map((g) => (g.id === goalId ? next : valueOf(g.id, lesson)));
        if (after.every((v) => v !== null && v !== "NO") && lesson < props.bell.length) setLesson(lesson + 1);
      }
    });
  }

  /** The answer about the lesson after a «нет»; a second tap takes it back. */
  function explain(goalId: string, why: Why) {
    triggerHaptic("light");
    const mark = markOf(goalId, lesson);
    if (!mark) return;
    setError(null);
    start(async () => {
      apply({ ...mark, ...why });
      const res = await explainMarkAction({ studentId: props.studentId, goalId, date: props.date, lessonNo: lesson, ...why });
      if (res?.error) setError(res.error);
    });
  }

  /** Marks suggested by the AI for the current lesson, applied one by one like taps. */
  function applyMany(list: { goalId: string; value: Value }[]): Promise<boolean> {
    setError(null);
    const lessonNo = lesson;
    return new Promise((resolve) =>
      start(async () => {
        let ok = true;
        for (const m of list) {
          apply({ goalId: m.goalId, lessonNo, value: m.value });
          const res = await setMarkAction({ studentId: props.studentId, goalId: m.goalId, date: props.date, lessonNo, value: m.value });
          if (res?.error) {
            setError(res.error);
            ok = false;
            break;
          }
        }
        resolve(ok);
      }),
    );
  }

  return (
    <div className="stack" aria-busy={pending}>
      <div className="lessons" role="group" aria-label={t("mark.lesson")}>
        {props.bell.map((time, i) => (
          <button key={time} type="button" className={lessonDone(i + 1) ? "done" : ""} aria-pressed={lesson === i + 1} onClick={() => setLesson(i + 1)}>
            <span className="dot" />{t("mark.lessonLabel", { n: i + 1, time })}
          </button>
        ))}
      </div>
      <div>
        {props.goals.map((g) => (
          <div key={g.id} className="goal-row">
            <span>{g.text}</span>
            <span className="seg" role="group" aria-label={g.text}>
              {(["YES", "NO", "NA"] as Value[]).map((v) => (
                <button key={v} type="button" className={CLS[v]} aria-pressed={valueOf(g.id, lesson) === v} onClick={() => set(g.id, v)}>
                  {label[v]}
                </button>
              ))}
            </span>
            {valueOf(g.id, lesson) === "NO" && <WhyNot goal={g.text} supports={g.promise ? [t("plan.promise", { text: g.promise })] : props.supports} mark={markOf(g.id, lesson)!} onChange={(why) => explain(g.id, why)} />}
          </div>
        ))}
      </div>
      {lessonDone(lesson) && lesson < props.bell.length && props.goals.some((g) => valueOf(g.id, lesson) === "NO") && (
        <button type="button" className="btn why-next" onClick={() => setLesson(lesson + 1)}>{t("why.next", { n: lesson + 1 })} →</button>
      )}
      {error && <p className="msg err" role="alert">{error}</p>}
      {props.ai && <VoiceMarks studentId={props.studentId} date={props.date} lesson={lesson} goals={props.goals} onApply={applyMany} />}
    </div>
  );
}

/** Two short questions after a «нет»: they look at the lesson before the child. Both may be skipped. */
function WhyNot({ goal, supports, mark, onChange }: { goal: string; supports: string[]; mark: Why; onChange: (why: Why) => void }) {
  const { t } = useI18n();
  const answer = (given: boolean, label: string) => (
    <button type="button" className="chip" aria-pressed={mark.supportGiven === given} onClick={() => onChange({ supportGiven: mark.supportGiven === given ? null : given })}>
      {label}
    </button>
  );
  return (
    <div className="why" role="group" aria-label={t("why.label", { goal })}>
      <div className="stack" style={{ gap: 4 }}>
        <b>{t("why.support")}</b>
        {supports.length > 0 && <span className="muted small">{supports.join(" · ")}</span>}
        <span className="chips">
          {answer(true, t("why.given"))}
          {answer(false, t("why.notGiven"))}
        </span>
      </div>
      <div className="stack" style={{ gap: 4 }}>
        <b>{t("why.barrier")}</b>
        <span className="chips">
          {BARRIER_LIST.map((b) => (
            <button key={b} type="button" className="chip" aria-pressed={mark.barrier === b} onClick={() => onChange({ barrier: mark.barrier === b ? null : b })}>
              <span aria-hidden="true"><Emoji e={BARRIER_ICON[b]} /></span> {t(`why.${b}`)}
            </button>
          ))}
        </span>
      </div>
      {mark.supportGiven === false && <p className="msg ok" role="status">{t("why.excused")}</p>}
      <p className="muted small">{t("why.private")}</p>
    </div>
  );
}
