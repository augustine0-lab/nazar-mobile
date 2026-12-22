import Link from "next/link";
import { Shell } from "@/components/Shell";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { hasActiveConsent } from "@/lib/access";
import * as S from "@/lib/services";
import { formatDate } from "@/lib/domain";
import { I } from "@/components/ui/Icon";
import { getT } from "@/lib/i18n/server";

export default async function TeacherHome() {
  const user = await requireUser("TEACHER");
  const { lang, t, L } = await getT();
  const db = getDb();
  const day = S.workDay();
  const kids = await S.studentsForActor(db, user);
  const rows = await Promise.all(
    kids.map(async (k) => {
      const [sum, consent, { school }] = await Promise.all([S.daySummary(db, k.id, day), hasActiveConsent(db, k.id), S.getStudent(db, k.id)]);
      const schoolGoals = sum.plan?.goals.filter((g) => g.place === "SCHOOL") ?? [];
      const lessonsDone = school.bellSchedule.filter((_, i) =>
        schoolGoals.length > 0 && schoolGoals.every((g) => sum.marks.some((m) => m.goalId === g.id && m.lessonNo === i + 1)),
      ).length;
      return { ...k, sum, consent, lessonsDone, lessons: school.bellSchedule.length, hasPlan: schoolGoals.length > 0 };
    }),
  );
  // What the adults promised in the plans; the same promise to several children is said once.
  const promises = new Map<string, string[]>();
  for (const r of rows) {
    if (!r.consent) continue;
    for (const g of r.sum.plan?.goals ?? []) {
      if (g.place !== "SCHOOL" || !g.promise) continue;
      const text = L(g.promise);
      promises.set(text, [...(promises.get(text) ?? []), r.displayName.split(" ")[0]]);
    }
  }
  return (
    <Shell current="/teacher">
      <div className="row between">
        <h1>{t("nav.myClass")}</h1>
        <span className="muted">{formatDate(day, lang)}</span>
      </div>

      <section className="card promises">
        <h2>{t("th.promised")}</h2>
        {promises.size ? (
          <ul>
            {[...promises].map(([text, names]) => <li key={text}><I name="deal" /> <span><b>{text}</b><br /><span className="muted small">{[...new Set(names)].join(", ")}</span></span></li>)}
          </ul>
        ) : (
          <p className="muted">{t("th.noPromises")}</p>
        )}
        <p className="muted small">{t("th.promisedHint")}</p>
      </section>

      <section className="card">
        <h2>{t("th.forAll")}</h2>
        <p className="muted small">{t("th.forAllHint")}</p>
        <div className="row">
          <Link className="btn" href="/teacher/portrait"><I name="portrait" /> {t("por.open")}</Link>
          <Link className="btn" href="/teacher/crash-test"><I name="crash" /> {t("crash.open")}</Link>
          <Link className="btn" href="/teacher/shelf"><I name="shelf" /> {t("shelf.open")}</Link>
        </div>
      </section>

      <section className="card">
        <h2>{t("th.kids")}</h2>
        <p className="muted small">{t("tc.onlyPlan")}</p>
        <div className="list">
          {rows.map((r) => (
            <Link key={r.id} href={`/teacher/student/${r.id}`} className="list-link">
              <span className="stack" style={{ gap: 2 }}>
                <b>{r.displayName}</b>
                <span className="muted small">{r.className}</span>
              </span>
              <span className="row">
                {!r.consent ? (
                  <span className="pill star">{t("tc.noConsent")}</span>
                ) : !r.hasPlan ? (
                  <span className="pill">{t("tc.planNotApproved")}</span>
                ) : (
                  <span className="pill num">{t("tc.lessonsMarked", { done: r.lessonsDone, total: r.lessons })}</span>
                )}
              </span>
            </Link>
          ))}
          {!rows.length && <p className="muted">{t("tc.empty")}</p>}
        </div>
      </section>
    </Shell>
  );
}
