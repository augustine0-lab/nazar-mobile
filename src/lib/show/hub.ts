// Running shows, kept only in the memory of the one Nazar server process (like the quiet room). The stage on the
// projector and the phones of the speakers listen to the same state. After a restart the stage brings the show back.
import type { ShowState } from "./state";

export type ShowRole = "stage" | "remote";
export type ShowMessage =
  | { type: "state"; state: ShowState; now: number; remotes: number; stage: boolean }
  /** Something was saved in the demo school; `by` is the screen of the stage that did it, if it was one of them. */
  | { type: "data"; by: string | null };

interface Listener {
  role: ShowRole;
  send: (m: ShowMessage) => void;
}
interface Show {
  state: ShowState;
  listeners: Map<string, Listener>;
  /** The last sign of life from the stage. */
  beatAt: number;
}

/** The stage speaks every 20 seconds; after a minute of silence its computer is gone and the school is free again. */
export const STAGE_SILENCE_MS = 60_000;
const KEEP_MS = 12 * 3_600_000;
export const SHOW_CODE_RE = /^[a-z0-9]{10}$/;

export class ShowHub {
  private shows = new Map<string, Show>();
  constructor(private clock: () => number = () => Date.now()) {}

  private stageOf(s: Show) {
    return [...s.listeners.values()].some((l) => l.role === "stage") && this.clock() - s.beatAt < STAGE_SILENCE_MS;
  }

  /** The show that is on a projector now. While there is one, nobody else may empty the school. */
  live(): string | null {
    for (const [code, s] of this.shows) if (this.stageOf(s)) return code;
    return null;
  }

  create(code: string, state: ShowState) {
    const now = this.clock();
    for (const [old, s] of this.shows) if (now - s.beatAt > KEEP_MS && !s.listeners.size) this.shows.delete(old);
    this.shows.set(code, { state, listeners: new Map(), beatAt: now });
  }

  state(code: string): ShowState | null {
    return this.shows.get(code)?.state ?? null;
  }

  set(code: string, state: ShowState) {
    const s = this.shows.get(code);
    if (!s) return;
    s.state = state;
    this.tell(s);
  }

  beat(code: string) {
    const s = this.shows.get(code);
    if (s) s.beatAt = this.clock();
  }

  private tell(s: Show) {
    const l = [...s.listeners.values()];
    const m: ShowMessage = { type: "state", state: s.state, now: this.clock(), remotes: l.filter((x) => x.role === "remote").length, stage: this.stageOf(s) };
    for (const x of l) x.send(m);
  }

  /** False when the server does not know the show (it was restarted): the stage has to bring it back first. */
  connect(code: string, id: string, listener: Listener): boolean {
    const s = this.shows.get(code);
    if (!s) return false;
    s.listeners.set(id, listener);
    if (listener.role === "stage") s.beatAt = this.clock();
    this.tell(s);
    return true;
  }

  disconnect(code: string, id: string) {
    const s = this.shows.get(code);
    if (s?.listeners.delete(id)) this.tell(s);
  }

  /** Called after every saved change, so the other screens of the stage show it at once. */
  changed(by: string | null) {
    for (const s of this.shows.values()) for (const l of s.listeners.values()) if (l.role === "stage") l.send({ type: "data", by });
  }
}

const g = globalThis as unknown as { __nazarShowHub?: ShowHub };
export function showHub(): ShowHub {
  g.__nazarShowHub ??= new ShowHub();
  return g.__nazarShowHub;
}
