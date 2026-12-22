// «Ничего о ребёнке без ребёнка»: the child's word about the plan, the question who a goal is for,
// and the class portrait. Pure functions only.
import type { PortraitSummary, VoiceAnswer } from "@/db/schema";
import type { CrashRule } from "./inclusion";
import { weekday } from "./index";

/* ---------- the child's word about the plan ---------- */

export const VOICE_ICON: Record<VoiceAnswer, string> = { FITS: "👍", CHANGE: "🔁", UNCLEAR: "❓" };
export const VOICE_LIST = Object.keys(VOICE_ICON) as VoiceAnswer[];

/** What the child may ask of the adults. Each one is something an adult does, not the child. */
export const VOICE_ASKS = [
  { key: "steps", icon: "🧩" },
  { key: "warn", icon: "⏰" },
  { key: "move", icon: "🤸" },
  { key: "wait", icon: "⏳" },
  { key: "quiet", icon: "🤝" },
  { key: "ask", icon: "💬" },
] as const;
export type VoiceAsk = (typeof VOICE_ASKS)[number]["key"];
export const MAX_ASKS = 3;

/** The answers when they fit this plan: one for every goal, known asks, at most three. Null otherwise. */
export function cleanVoice(goalIds: readonly string[], answers: Record<string, string>, asks: readonly string[]) {
  if (!goalIds.length || !goalIds.every((id) => VOICE_LIST.includes(answers[id] as VoiceAnswer))) return null;
  const known = VOICE_ASKS.map((a) => a.key).filter((k) => asks.includes(k));
  if (known.length > MAX_ASKS) return null;
  return { answers: Object.fromEntries(goalIds.map((id) => [id, answers[id] as VoiceAnswer])), asks: known as string[] };
}

/* ---------- the evening question for the family ---------- */

/** About what was good and what helped, never «как ты себя вёл». */
export const EVENING_QUESTIONS = ["ph.q1", "ph.q2", "ph.q3", "ph.q4", "ph.q5"] as const;
/** One question a school day, the same for the whole evening. */
export const questionOfDay = (date: string) => (weekday(date) - 1) % EVENING_QUESTIONS.length;

/* ---------- who is this goal for ---------- */

/** Each kind has a reason and a rewording in the messages: goal.<kind>.why, .adult, .child, .promise. */
export const GOAL_FLAGS = ["eyes", "shout", "sit", "first", "bother"] as const;
export type GoalFlag = (typeof GOAL_FLAGS)[number];

/** Beginnings of words, both languages: Cyrillic has no \b in JavaScript, and Kazakh endings vary. */
const FLAG_WORDS: Record<GoalFlag, RegExp> = {
  eyes: /смотр\S* в глаза|зрительн\S* контакт|көзіне? қара|көзге қара/,
  shout: /не выкрик|без выкрик|молчит|сидит тихо|вед[её]т себя тихо|не разговарива|айғайламай|үндемей|тыныш отыр|сөйлемей/,
  sit: /оста[её]тся на месте|сидит на месте|сидит спокойно|сидит ровно|сидит до|не вста[её]т|не вертится|не [её]рзает|не бегает|орнында отыр|орнынан тұрмай|қозғалмай/,
  first: /с первого раза|с первого слова|слушается|беспрекословно|бірінші реттен|тіл алады|айтқанды бірден/,
  bother: /не меша|не отвлека\S* друг|не балу|вед[её]т себя хорошо|хорошее поведение|кедергі жасамай|кедергі келтірмей|тентектік/,
};

/**
 * Is the goal about being convenient rather than about learning and taking part? A hint for the psychologist,
 * who may keep the words: the rule reads words, not the child's situation.
 */
export function goalFlag(text: string): GoalFlag | null {
  const s = text.toLowerCase().replace(/\s+/g, " ");
  return GOAL_FLAGS.find((k) => FLAG_WORDS[k].test(s)) ?? null;
}

/* ---------- the class portrait ---------- */

/**
 * «Мне легче, когда…»: conditions of work, each with two sides that are both fine. Not learning styles and not a type
 * of pupil: the same person may answer differently tomorrow, and the page says so.
 */
export const PORTRAIT_QUESTIONS = [
  { key: "sound", a: "🎧", b: "🔊" },
  { key: "body", a: "🪑", b: "🤸" },
  { key: "task", a: "🖼️", b: "🧩" },
  { key: "who", a: "🧒", b: "🤝" },
  { key: "answer", a: "🎤", b: "📝" },
  { key: "start", a: "🎯", b: "⏳" },
] as const;
export type PortraitKey = (typeof PORTRAIT_QUESTIONS)[number]["key"];
export const PORTRAIT_RE = new RegExp(`^[ab]{${PORTRAIT_QUESTIONS.length}}$`);

/** With fewer people a portrait would say too much about each of them. */
export const PORTRAIT_MIN_PEOPLE = 5;
/** Smaller groups are not counted out loud. */
export const PORTRAIT_MIN_SHOWN = 3;
export const PORTRAIT_HOURS = 3;

export function portraitSummary(answers: readonly string[]): PortraitSummary {
  const firsts = PORTRAIT_QUESTIONS.map((_, i) => answers.filter((x) => x[i] === "a").length);
  // The set made of the most frequent answers. On a tie both sides count as frequent, in favour of the «average pupil».
  const usual = firsts.map((n) => (n * 2 === answers.length ? "ab" : n * 2 > answers.length ? "a" : "b"));
  return {
    people: answers.length,
    first: Object.fromEntries(PORTRAIT_QUESTIONS.map((q, i) => [q.key, firsts[i]])),
    sets: new Set(answers).size,
    average: answers.filter((x) => usual.every((u, i) => u.includes(x[i]))).length,
  };
}

/** A group's size for the screen: one or two people are «few», and then the other side is «most». */
export type Shown = number | "few" | "most";

export interface PortraitRow {
  key: PortraitKey;
  a: Shown;
  b: Shown;
  /** Both sides are real groups: the lesson needs a choice here. */
  both: boolean;
}

const isFew = (n: number) => n > 0 && n < PORTRAIT_MIN_SHOWN;

export function portraitRows(p: PortraitSummary): PortraitRow[] {
  return PORTRAIT_QUESTIONS.map(({ key }) => {
    const a = p.first[key] ?? 0;
    const b = p.people - a;
    // The number of people is on the page, so a small side could be found by subtraction: then neither is a number.
    const show = (n: number, other: number): Shown => (isFew(n) ? "few" : isFew(other) ? "most" : n);
    return { key, a: show(a, b), b: show(b, a), both: a >= PORTRAIT_MIN_SHOWN && b >= PORTRAIT_MIN_SHOWN };
  });
}

/** Which question of the portrait each rule of the crash test is about. The hard side is always the second one. */
const RULE_QUESTION: Record<CrashRule, PortraitKey> = { long: "body", sit: "body", steps: "task", switch: "start" };

/** How many people of this class work better without what the rule found; null when it is nobody or too few to say. */
export function hardFor(p: PortraitSummary, rule: CrashRule): number | "most" | null {
  const { b } = portraitRows(p).find((r) => r.key === RULE_QUESTION[rule])!;
  return b === "few" || b === 0 ? null : b;
}
