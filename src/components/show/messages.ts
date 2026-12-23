import type { Act } from "@/lib/show/scenario";

/** From the stage to a screen. */
export type FrameCall = { nz: "acts"; id: string; acts: Act[] } | { nz: "refresh" };
/** From a screen to the stage. */
export type FrameNews = { nz: "ready" } | { nz: "done"; id: string; ok: boolean } | { nz: "key"; key: "PageDown" | "PageUp" };
