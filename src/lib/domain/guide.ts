// «Приёмы» and «Справка»: what the teacher sees on the lesson leads to a technique, and a question leads to an answer
// with a button. Only the structure is here; the texts are in messages/guide.ts. Pure data and functions.
import type { Barrier, Role } from "@/db/schema";
import type { BarrierReport } from "./inclusion";

/* ---------- techniques, found by what happens on the lesson ---------- */

/** Techniques of the library; the titles are stored in the database as "@demo.tech.<key>.title". */
export const TECH_ICON = { card: "📅", praise: "👏", self: "✅", instr: "💬", chunk: "🧩", move: "🤸", seat: "🪑", visual: "🗂️" } as const;
export type TechKey = keyof typeof TECH_ICON;
export const TECH_KEYS = Object.keys(TECH_ICON) as TechKey[];

/** The guide key of a stored technique, or null for one that a school added itself. */
export function techKey(title: string): TechKey | null {
  const k = /^@demo\.tech\.(\w+)\.title$/.exec(title)?.[1];
  return k && k in TECH_ICON ? (k as TechKey) : null;
}

export type GuideTool = "shelf" | "crash-test" | "board" | "portrait";
export interface Situation {
  key: string;
  icon: string;
  /** Reasons from the honest card that point here. */
  barriers: readonly Barrier[];
  /** Best fit first. */
  techniques: readonly TechKey[];
  /** The page that helps to change the lesson before anyone works on the child. */
  tool: GuideTool;
}
export const SITUATIONS = [
  { key: "start", icon: "📝", barriers: ["longTask", "unclear"], techniques: ["instr", "chunk", "visual"], tool: "shelf" },
  { key: "half", icon: "🧩", barriers: [], techniques: ["chunk", "self", "card"], tool: "crash-test" },
  { key: "noise", icon: "🔊", barriers: ["noise"], techniques: ["seat", "self", "instr"], tool: "board" },
  { key: "sit", icon: "🤸", barriers: ["longSit"], techniques: ["move", "chunk", "seat"], tool: "crash-test" },
  { key: "switch", icon: "🔀", barriers: ["switch"], techniques: ["visual", "instr", "praise"], tool: "board" },
  { key: "shout", icon: "🙋", barriers: [], techniques: ["praise", "card", "self"], tool: "portrait" },
] as const satisfies readonly Situation[];
export type SituationKey = (typeof SITUATIONS)[number]["key"];

/** How many of the teacher's own reasons after «нет» point at each situation. */
export function situationCounts(report: Pick<BarrierReport, "barriers">): Record<SituationKey, number> {
  const n = (s: Situation) => report.barriers.filter((b) => s.barriers.includes(b.barrier)).reduce((a, b) => a + b.n, 0);
  return Object.fromEntries(SITUATIONS.map((s) => [s.key, n(s)])) as Record<SituationKey, number>;
}

/** The situation to open: the one asked for, else the one the marks name most often, else the first. */
export function pickSituation(asked: string | undefined, counts: Record<SituationKey, number>): (typeof SITUATIONS)[number] {
  const found = SITUATIONS.find((s) => s.key === asked);
  return found ?? [...SITUATIONS].sort((a, b) => counts[b.key] - counts[a.key])[0];
}

/* ---------- help: questions and answers ---------- */

export const SOURCES = {
  nice: "https://www.nice.org.uk/guidance/ng87",
  wolraich: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7067282",
  pyle: "https://journals.sagepub.com/doi/10.1177/0014402917706370",
  gaastra: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4757442/",
  royer: "https://journals.sagepub.com/doi/10.1177/0741932517751054",
  fabiano: "https://pubmed.ncbi.nlm.nih.gov/19131150/",
  moore: "https://ore.exeter.ac.uk/repository/handle/10871/33886",
  paruthi: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4877308",
  gray: null,
  kratochwill: null,
  cast: "https://udlguidelines.cast.org",
} as const;
export type SourceKey = keyof typeof SOURCES;
export const SOURCE_KEYS = Object.keys(SOURCES) as SourceKey[];

type Adult = Exclude<Role, "STUDENT">;
export interface HelpTopic {
  id: string;
  /** Texts are help.<id>.q and help.<id>.1 … help.<id>.<n>. */
  n: number;
  /** Who sees it; everyone when left out. */
  for?: readonly Adult[];
  /** Where the button leads. */
  href?: string;
  sources?: readonly SourceKey[];
  /** Other words people look for, in both languages. */
  words?: string;
}

/** «Как это сделать в Nazar»: the reader's own tasks only. */
export const HELP_HOW: readonly HelpTopic[] = [
  { id: "mark", n: 2, for: ["TEACHER"], href: "/teacher" },
  { id: "no", n: 2, for: ["TEACHER"], href: "/teacher" },
  { id: "crash", n: 2, for: ["TEACHER"], href: "/teacher/crash-test" },
  { id: "shelf", n: 2, for: ["TEACHER"], href: "/teacher/shelf" },
  { id: "portrait", n: 2, for: ["TEACHER"], href: "/teacher/portrait" },
  { id: "read", n: 2, for: ["TEACHER"], href: "/teacher/read" },
  { id: "locked", n: 1, words: "недоступны согласие қолжетімсіз", for: ["TEACHER"] },

  { id: "day", n: 2, for: ["PARENT"], href: "/parent" },
  { id: "plan", n: 2, for: ["PARENT"], href: "/parent/plan" },
  { id: "reward", n: 2, for: ["PARENT"], href: "/parent/rewards" },
  { id: "homework", n: 2, for: ["PARENT"], href: "/parent/homework" },
  { id: "who", n: 2, words: "безопасность конфиденциальность защита удалить құпиялық қауіпсіздік", for: ["PARENT"], href: "/parent/plan" },

  { id: "newplan", n: 2, for: ["PSYCHOLOGIST"], href: "/psych" },
  { id: "voice", n: 2, for: ["PSYCHOLOGIST"], href: "/psych" },
  { id: "why", n: 2, for: ["PSYCHOLOGIST"], href: "/psych" },
  { id: "trial", n: 3, words: "проверка эксперимент", for: ["PSYCHOLOGIST"], href: "/techniques", sources: ["kratochwill"] },
  { id: "passport", n: 1, for: ["PSYCHOLOGIST", "TEACHER"] },

  { id: "add", n: 2, for: ["ADMIN"], href: "/admin#people" },
  { id: "move", n: 1, for: ["ADMIN"], href: "/admin#move" },
  { id: "password", n: 1, words: "логин вход", for: ["ADMIN"], href: "/admin#reset" },
  { id: "ai", n: 2, words: "искусственный интеллект gemini согласие жасанды интеллект", for: ["ADMIN"], href: "/admin#ai" },

  { id: "view", n: 1, words: "шрифт буквы цвет зрение қаріп түс" },
];

/** «О СДВГ коротко»: the same for every adult in the team, except what is only for home. */
export const HELP_ABOUT: readonly HelpTopic[] = [
  { id: "lazy", n: 2, words: "что такое сдвг диагноз зтгс деген не", sources: ["nice"] },
  { id: "works", n: 3, sources: ["pyle", "gaastra", "fabiano", "moore"] },
  { id: "home", n: 4, for: ["PARENT", "PSYCHOLOGIST"] },
  { id: "avoid", n: 3, words: "наказание ошибки жаза" },
  { id: "lesson", n: 2, sources: ["nice", "cast"] },
  { id: "meds", n: 2, words: "таблетки препараты врач дәрігер", sources: ["nice", "wolraich"] },
  { id: "sleep", n: 2, words: "сон отбой усталость шаршау", sources: ["paruthi"] },
  { id: "stories", n: 1, for: ["PARENT", "PSYCHOLOGIST"], sources: ["gray"] },
];

/** Three first steps for a new person: texts are help.go.<role>.<n>.t and .b. */
export const HELP_START: Record<Adult, readonly [string, string, string]> = {
  TEACHER: ["/teacher", "/teacher/crash-test", "/techniques"],
  PARENT: ["/parent/plan", "/parent", "/parent/homework"],
  PSYCHOLOGIST: ["/psych", "/techniques", "/chat"],
  ADMIN: ["/admin#people", "/admin#link", "/admin#ai"],
};

export const topicsFor = (list: readonly HelpTopic[], role: Role) => list.filter((x) => !x.for || (x.for as readonly Role[]).includes(role));

/** Lower case, «ё» as «е», no punctuation: what a search compares. */
export const plain = (s: string) => s.toLowerCase().replaceAll("ё", "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** «награда» finds «награды»: a long word is compared without its last vowels. Kazakh endings only add letters. */
const stem = (w: string) => (w.length > 4 ? w.replace(/[аеиоуыюяйь]{1,2}$/, "") : w);

/** Every word of the question must be in the text, as a whole word or its beginning. */
export function matches(text: string, query: string): boolean {
  const words = plain(text).split(" ");
  return plain(query).split(" ").every((q) => words.some((w) => w.startsWith(stem(q))));
}
