import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { openDb, type DB } from "@/db";
import * as s from "@/db/schema";
import { seed } from "@/db/seed";
import { AccessDenied, type Actor } from "@/lib/access";
import * as D from "@/lib/domain";
import * as G from "@/lib/guide-services";
import { dictionary, LANGS } from "@/lib/i18n";

let db: DB;
const actor = (login: string): Actor => {
  const u = db.select().from(s.users).where(eq(s.users.login, login)).get()!;
  return { id: u.id, role: u.role, schoolId: u.schoolId };
};
beforeEach(() => {
  db = openDb(":memory:");
  migrate(db, { migrationsFolder: "drizzle" });
  seed(db);
});

const ADULTS = ["TEACHER", "PARENT", "PSYCHOLOGIST", "ADMIN"] as const;

describe("guide texts", () => {
  it("every situation, technique, help topic and source has its texts in both languages", () => {
    const keys = [
      ...D.SITUATIONS.flatMap((x) => ["title", "why", "q1", "q2"].map((k) => `sit.${x.key}.${k}`)),
      ...D.TECH_KEYS.flatMap((x) => ["1", "2", "3", "say", "mind", "fact"].map((k) => `tg.${x}.${k}`)),
      ...[...D.HELP_HOW, ...D.HELP_ABOUT].flatMap((x) => [`help.${x.id}.q`, ...Array.from({ length: x.n }, (_, i) => `help.${x.id}.${i + 1}`)]),
      ...ADULTS.flatMap((r) => [1, 2, 3].flatMap((n) => [`help.go.${r}.${n}.t`, `help.go.${r}.${n}.b`])),
      ...D.SOURCE_KEYS.map((k) => `src.${k}`),
    ];
    for (const lang of LANGS) {
      const all = dictionary(lang);
      expect(keys.filter((k) => !all[k])).toEqual([]);
    }
  });

  it("no help text is written and never shown", () => {
    const topics = new Map([...D.HELP_HOW, ...D.HELP_ABOUT].map((x) => [x.id, x.n]));
    const lost = Object.keys(dictionary("ru")).filter((k) => {
      const m = /^help\.(\w+)\.(\d+)$/.exec(k);
      return m && m[1] !== "doctor" && !(Number(m[2]) <= (topics.get(m[1]) ?? 0));
    });
    expect(lost).toEqual([]);
  });
});

describe("from a situation to a technique", () => {
  it("every reason of the honest card leads to one situation, and every technique can be reached", () => {
    for (const b of s.BARRIERS) expect(D.SITUATIONS.filter((x) => (x.barriers as readonly string[]).includes(b))).toHaveLength(1);
    const library = db.select().from(s.techniques).all().map((x) => D.techKey(x.title));
    expect(new Set(library)).toEqual(new Set(D.TECH_KEYS));
    expect(new Set(D.SITUATIONS.flatMap((x) => [...x.techniques]))).toEqual(new Set(D.TECH_KEYS));
    expect(D.techKey("Свой приём школы")).toBeNull();
  });

  it("opens what the marks name most often, unless a situation is asked for", () => {
    const none = D.situationCounts({ barriers: [] });
    const counts = D.situationCounts({ barriers: [{ barrier: "longSit", n: 3 }, { barrier: "longTask", n: 2 }, { barrier: "unclear", n: 2 }] });
    expect(counts).toMatchObject({ start: 4, sit: 3, noise: 0 });
    expect(D.pickSituation(undefined, counts).key).toBe("start");
    expect(D.pickSituation("noise", counts).key).toBe("noise");
    expect(D.pickSituation("nonsense", none).key).toBe("start");
  });

  it("shows the team's own children only, and says what was already tried", async () => {
    const book = await G.guideFor(db, actor("aigul"));
    expect(book.kids.map((k) => k.name).sort()).toEqual(["Алия", "Мирас"]);
    const of = (key: string) => book.notes.get(db.select().from(s.techniques).all().find((x) => D.techKey(x.title) === key)!.id)!;
    expect(of("chunk").keep.map((k) => k.name)).toEqual(["Мирас"]);
    expect(of("move").running.map((k) => k.name)).toEqual(["Алия"]);
    expect(book.busy.map((k) => k.name)).toEqual(["Алия"]);
    expect(book.report.barriers[0].barrier).toBe("longTask");
    await expect(G.guideFor(db, actor("gulnar"))).rejects.toThrow(AccessDenied);
  });

  it("leaves out a child whose parent has not agreed or has withdrawn consent", async () => {
    expect((await G.guideFor(db, actor("nurlan"))).kids).toEqual([]);
    db.update(s.consents).set({ revokedAt: new Date() }).run();
    const book = await G.guideFor(db, actor("aigul"));
    expect(book.kids).toEqual([]);
    expect(book.notes.size).toBe(0);
    expect(book.report.no).toBe(0);
  });
});

describe("help", () => {
  it("each role gets its own tasks", () => {
    const ids = (r: (typeof ADULTS)[number]) => D.topicsFor(D.HELP_HOW, r).map((x) => x.id);
    expect(ids("TEACHER")).toContain("mark");
    expect(ids("PARENT")).not.toContain("mark");
    expect(ids("ADMIN")).toEqual(["add", "move", "password", "ai", "view"]);
    // A button never leads to a page of another role.
    const home = { TEACHER: "/teacher", PARENT: "/parent", PSYCHOLOGIST: "/psych", ADMIN: "/admin" };
    for (const r of ADULTS)
      for (const href of [...D.topicsFor([...D.HELP_HOW, ...D.HELP_ABOUT], r).map((x) => x.href), ...D.HELP_START[r]])
        if (href) expect(href.startsWith(home[r]) || ["/techniques", "/chat"].includes(href), `${r} ${href}`).toBe(true);
  });

  it("search forgives endings, letter case and «ё»", () => {
    expect(D.matches("Какие награды работают лучше?", "награда")).toBe(true);
    expect(D.matches("Ребёнок спит", "РЕБЕНОК")).toBe(true);
    expect(D.matches("Балаға қанша ұйқы керек?", "ұйқы")).toBe(true);
    expect(D.matches("Как отметить урок?", "урок сон")).toBe(false);
    expect(D.matches("Как отметить урок?", "рок")).toBe(false);
  });
});
