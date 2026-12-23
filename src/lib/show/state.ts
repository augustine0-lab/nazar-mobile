// The state of a running show and the one place that changes it. The server uses it for commands from the
// phones, the stage uses it at once on its own buttons, so the show goes on even if the connection drops.
import { ROUTES, routeSteps, type Route } from "./scenario";

export interface ShowState {
  route: Route;
  /** Position in the route. */
  step: number;
  /** How many beats of this step are done. */
  beat: number;
  /** The last extra asked for; `n` grows, so the same extra can be asked for again. */
  extra: { id: string; n: number } | null;
  /** Grows when the screens must open again: a repeated step or a reset school. */
  run: number;
  /** Server time when the title screen was left. */
  startedAt: number | null;
  auto: boolean;
  /** People in the room, for the support shelf. */
  people: number;
}

export type ShowCommand =
  | { cmd: "forward" }
  | { cmd: "back" }
  | { cmd: "goto"; step: number }
  | { cmd: "extra"; id: string }
  | { cmd: "again" }
  | { cmd: "auto"; on: boolean }
  | { cmd: "clock" };

export const newShow = (route: Route, people: number): ShowState => ({ route, step: 0, beat: 0, extra: null, run: 0, startedAt: null, auto: false, people });

const at = (s: ShowState, step: number, now: number): ShowState => ({
  ...s,
  step,
  beat: 0,
  extra: null,
  // The clock starts when the title screen is left for the first time.
  startedAt: s.startedAt ?? (step > 0 ? now : null),
});

export function apply(s: ShowState, c: ShowCommand, now: number): ShowState {
  const steps = routeSteps(s.route);
  switch (c.cmd) {
    case "forward":
      if (s.beat < steps[s.step].beats.length) return { ...s, beat: s.beat + 1 };
      return s.step < steps.length - 1 ? at(s, s.step + 1, now) : { ...s, auto: false };
    case "back":
      // Back to the start of this step first, as in slides with animations; then to the step before.
      if (s.beat > 0) return { ...at(s, s.step, now), run: s.run + 1 };
      return s.step > 0 ? { ...at(s, s.step - 1, now), auto: false } : s;
    case "goto":
      return Number.isInteger(c.step) && c.step >= 0 && c.step < steps.length ? { ...at(s, c.step, now), run: s.run + 1 } : s;
    case "extra":
      return steps[s.step].extras.some((e) => e.id === c.id) ? { ...s, auto: false, extra: { id: c.id, n: (s.extra?.n ?? 0) + 1 } } : s;
    case "again":
      return { ...at(s, s.step, now), run: s.run + 1 };
    case "auto":
      return { ...s, auto: c.on };
    case "clock":
      return { ...s, startedAt: s.step > 0 ? now : null };
  }
}

/** A state kept in the browser may be old or broken: anything that does not fit the script is refused. */
export function readState(v: unknown): ShowState | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Partial<ShowState>;
  if (typeof s.route !== "string" || !Object.hasOwn(ROUTES, s.route)) return null;
  const steps = routeSteps(s.route);
  const int = (n: unknown, min: number, max: number): n is number => Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
  if (!int(s.step, 0, steps.length - 1) || !int(s.run, 0, 1e6) || !int(s.people, 1, 1000)) return null;
  return {
    route: s.route,
    step: s.step,
    beat: int(s.beat, 0, steps[s.step].beats.length) ? s.beat : 0,
    extra: s.extra && steps[s.step].extras.some((e) => e.id === s.extra!.id) && int(s.extra.n, 1, 1e6) ? { id: s.extra.id, n: s.extra.n } : null,
    run: s.run,
    startedAt: typeof s.startedAt === "number" && Number.isFinite(s.startedAt) ? s.startedAt : null,
    auto: s.auto === true,
    people: s.people,
  };
}

/** Seconds the plan gives to everything before this step. */
export const plannedBefore = (route: Route, step: number) => routeSteps(route).slice(0, step).reduce((n, s) => n + s.sec, 0);
