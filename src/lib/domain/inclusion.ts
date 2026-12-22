// «Проверяем среду, а не ребёнка»: the honest card, the support shelf, the lesson crash test and
// «Один экран, одно дело». Pure functions only.
import type { Barrier } from "@/db/schema";
import type { BoardStep } from "./concepts";
import { MAX_BOARD_STEPS, MAX_STEP_MINUTES } from "./concepts";
import { isExcused } from "./index";

/* ---------- the honest card ---------- */

export const BARRIER_ICON: Record<Barrier, string> = { noise: "🔊", longTask: "📜", longSit: "🪑", switch: "🔀", unclear: "❓" };
export const BARRIER_LIST = Object.keys(BARRIER_ICON) as Barrier[];
/** Weeks of marks the psychologist's summary looks at. */
export const BARRIER_WEEKS = 4;

export interface BarrierReport {
  /** Every NO at school in the period. */
  no: number;
  /** Of them, those with a reason named by the teacher. */
  explained: number;
  /** Of them, those where the child did not get the support; they do not count against the child. */
  excused: number;
  /** Reasons, the most frequent first. */
  barriers: { barrier: Barrier; n: number }[];
}

export function barrierReport(
  marks: readonly { lessonNo: number; value: string; supportGiven?: boolean | null; barrier?: Barrier | null }[],
): BarrierReport {
  const no = marks.filter((m) => m.lessonNo > 0 && m.value === "NO");
  const count = new Map<Barrier, number>();
  for (const m of no) if (m.barrier) count.set(m.barrier, (count.get(m.barrier) ?? 0) + 1);
  return {
    no: no.length,
    explained: no.filter((m) => m.barrier).length,
    excused: no.filter(isExcused).length,
    barriers: [...count].map(([barrier, n]) => ({ barrier, n })).sort((a, b) => b.n - a.n),
  };
}

/* ---------- the support shelf ---------- */

/** What a pupil can take. Five at most: with more, choosing becomes a task of its own (W3C, cognitive accessibility). */
export const SHELF_SUPPORTS = [
  { key: "steps", icon: "🧩" },
  { key: "example", icon: "🖼️" },
  { key: "minute", icon: "⏳" },
  { key: "move", icon: "🤸" },
  { key: "speak", icon: "🎤" },
] as const;
export type ShelfSupport = (typeof SHELF_SUPPORTS)[number]["key"];
export const isShelfSupport = (v: unknown): v is ShelfSupport => SHELF_SUPPORTS.some((s) => s.key === v);

/** Fewer picks than this are not shown, so that one child who took a support cannot be recognised. */
export const SHELF_MIN_SHOWN = 3;
export const SHELF_HOURS = 3;
export const SHELF_PEOPLE = { min: 3, max: 60, default: 25 } as const;
export const SHELF_CODE_RE = /^\d{6}$/;

/** `n` is null when the support was taken, but by too few people to show. */
export interface ShelfCount {
  support: ShelfSupport;
  n: number | null;
  /** A third of the room took the same support: the task needs changing, not the children. */
  forAll: boolean;
}

export function shelfCounts(picks: readonly { support: string }[], people: number): ShelfCount[] {
  const bar = Math.max(SHELF_MIN_SHOWN, Math.ceil(people / 3));
  return SHELF_SUPPORTS.map(({ key }) => {
    const n = picks.filter((p) => p.support === key).length;
    return { support: key, n: n > 0 && n < SHELF_MIN_SHOWN ? null : n, forAll: n >= bar };
  });
}

/* ---------- the lesson crash test ---------- */

export const STAGE_KINDS = ["listen", "write", "talk", "move"] as const;
export type StageKind = (typeof STAGE_KINDS)[number];
export const STAGE_ICON: Record<StageKind, string> = { listen: "👂", write: "✏️", talk: "👫", move: "🤸" };

export interface Stage {
  kind: StageKind;
  text: string;
  minutes: number;
  /** How many actions the teacher names in one go when giving the task. */
  steps: number;
  /** The teacher warns that this stage is about to end. */
  warn: boolean;
}

/**
 * All four limits are our working ones and are called so on the page. Ten minutes on one activity is a guide taken from
 * Godwin et al. (2016): off-task behaviour grew with the length of an activity in ordinary classes, with no exact cut-off.
 */
export const LONG_STAGE_MIN = 10;
export const MANY_STEPS = 3;
export const LONG_SIT_MIN = 20;
export const MOVE_MIN = 2;
export const MAX_STAGE_STEPS = 6;

export const CRASH_RULES = ["long", "steps", "sit", "switch"] as const;
export type CrashRule = (typeof CRASH_RULES)[number];

export interface CrashFinding {
  rule: CrashRule;
  /** The stage where the fix goes. */
  stage: number;
  /** Minutes of the lesson, from inclusive to exclusive. */
  from: number;
  to: number;
}

export interface CrashResult {
  minutes: number;
  findings: CrashFinding[];
  /** For each minute, how many rules point at it. */
  load: number[];
  red: number;
}

/** Walks through the lesson minute by minute. The result says where to look closer; it does not predict behaviour. */
export function crashTest(stages: readonly Stage[]): CrashResult {
  const findings: CrashFinding[] = [];
  let at = 0;
  let satFrom = 0;
  stages.forEach((s, i) => {
    const end = at + s.minutes;
    if (s.kind === "move") {
      satFrom = end;
    } else {
      if (s.minutes > LONG_STAGE_MIN) findings.push({ rule: "long", stage: i, from: at + LONG_STAGE_MIN, to: end });
      if (s.steps >= MANY_STEPS) findings.push({ rule: "steps", stage: i, from: at, to: Math.min(end, at + 2) });
      // One finding per sitting stretch, on the stage where the limit is crossed; it grows until the next movement.
      if (end - satFrom > LONG_SIT_MIN) {
        const last = findings.filter((f) => f.rule === "sit").at(-1);
        const from = satFrom + LONG_SIT_MIN;
        if (last && last.from === from) last.to = end;
        else findings.push({ rule: "sit", stage: i, from, to: end });
      }
    }
    if (!s.warn && i < stages.length - 1) findings.push({ rule: "switch", stage: i, from: end - 1, to: end });
    at = end;
  });
  findings.sort((a, b) => a.from - b.from || CRASH_RULES.indexOf(a.rule) - CRASH_RULES.indexOf(b.rule));
  const load = Array.from({ length: at }, (_, m) => findings.filter((f) => f.from <= m && m < f.to).length);
  return { minutes: at, findings, load, red: load.filter(Boolean).length };
}

/**
 * The lesson with one finding fixed. The lesson never gets longer: a movement break takes its two minutes
 * from the stage it splits. The same stages come back when there is no room for one more stage.
 */
export function fixStage(stages: readonly Stage[], f: CrashFinding, moveText: string): Stage[] {
  const s = stages[f.stage];
  const swap = (...next: Stage[]) => [...stages.slice(0, f.stage), ...next, ...stages.slice(f.stage + 1)];
  if (f.rule === "steps") return swap({ ...s, steps: 1 });
  if (f.rule === "switch") return swap({ ...s, warn: true });
  const move: Stage = { kind: "move", text: moveText, minutes: MOVE_MIN, steps: 1, warn: true };
  const start = stages.slice(0, f.stage).reduce((a, x) => a + x.minutes, 0);
  const rest = s.minutes - MOVE_MIN;
  // Sitting too long is cured right where the limit is reached; a long stage is cut in the middle.
  const first = f.rule === "sit" ? Math.min(f.from - start, rest) : Math.ceil(rest / 2);
  if (first < 1 && stages.length < MAX_BOARD_STEPS && rest >= 1) return swap(move, { ...s, minutes: rest });
  const second = rest - first;
  if (first < 1 || stages.length + (second > 0 ? 2 : 1) > MAX_BOARD_STEPS) return [...stages];
  return second > 0
    ? swap({ ...s, minutes: first, warn: true }, move, { ...s, minutes: second, steps: 1 })
    : swap({ ...s, minutes: first, warn: true }, { ...move, warn: s.warn });
}

const KIND_BY_ICON: Record<string, StageKind> = { "🤸": "move", "🏃": "move", "🙆": "move", "👫": "talk", "👥": "talk", "🗣️": "talk", "👂": "listen", "👋": "listen", "📖": "listen" };

/** A lesson from the class board as a draft for the test: the kind of work is guessed from the picture. */
export const stagesFromBoard = (steps: readonly BoardStep[]): Stage[] =>
  steps.map((s) => ({ kind: KIND_BY_ICON[s.icon] ?? "write", text: s.text, minutes: s.minutes, steps: 1, warn: false }));

export const stagesToBoard = (stages: readonly Stage[]): BoardStep[] =>
  // "|" separates the columns of the board text, so it cannot stay inside a name.
  stages.map((s) => ({ icon: STAGE_ICON[s.kind], text: s.text.replaceAll("|", "/").trim(), minutes: s.minutes }));

export const clampMinutes = (n: number) => Math.max(1, Math.min(MAX_STEP_MINUTES, Math.round(n) || 1));

/* ---------- «Один экран, одно дело» ---------- */

export const DAY_PARTS = ["morning", "afternoon", "evening"] as const;
export type DayPart = (typeof DAY_PARTS)[number];
export const isDayPart = (v: unknown): v is DayPart => (DAY_PARTS as readonly unknown[]).includes(v);
export const NOON = 12;
export const EVENING_HOUR = 18;
export const dayPart = (hour: number): DayPart => (hour < NOON ? "morning" : hour < EVENING_HOUR ? "afternoon" : "evening");

export type NowKind = "plan" | "mood" | "schedule" | "homework" | "bag" | "rest";
/** What matters first at each part of the day. */
const NOW_ORDER: Record<DayPart, NowKind[]> = {
  // A question about a new plan comes rarely, so it may go before the homework.
  morning: ["mood", "plan", "schedule"],
  afternoon: ["plan", "homework", "mood", "bag"],
  evening: ["bag", "plan", "homework", "mood"],
};

/** The one thing the pupil's first screen shows now: the first one in the order that is still open. */
export function nowKind(part: DayPart, open: Record<Exclude<NowKind, "rest">, boolean>): NowKind {
  return NOW_ORDER[part].find((k) => k !== "rest" && open[k]) ?? "rest";
}
