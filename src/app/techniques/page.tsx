import Link from "next/link";
import { Shell } from "@/components/Shell";
import { EvidenceMark, TechniqueCard } from "@/components/guide/TechniqueCard";
import { Emoji } from "@/components/ui/Emoji";
import { I, type IconName } from "@/components/ui/Icon";
import { getDb } from "@/db";
import { EVIDENCE } from "@/db/schema";
import * as C from "@/lib/concept-services";
import * as D from "@/lib/domain";
import * as G from "@/lib/guide-services";
import type { MsgKey } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import * as S from "@/lib/services";
import { requireUser } from "@/lib/session";

const TOOL: Record<D.GuideTool, { icon: IconName; label: MsgKey }> = {
  shelf: { icon: "shelf", label: "shelf.open" },
  "crash-test": { icon: "crash", label: "crash.open" },
  board: { icon: "classForAll", label: "board.title" },
  portrait: { icon: "portrait", label: "por.open" },
};
const ORDER = Object.fromEntries(EVIDENCE.map((e, i) => [e, i]));

/** «Что делать на уроке, если…»: from what happens to the lesson first, and only then to a technique. */
export default async function TechniquesPage({ searchParams }: { searchParams: Promise<{ s?: string; view?: string }> }) {
  const user = await requireUser("TEACHER", "PSYCHOLOGIST");
  const { t } = await getT();
  const db = getDb();
  const { s: asked, view } = await searchParams;
  const all = view === "all";
  const teacher = user.role === "TEACHER";
  const [library, book, ownClasses] = await Promise.all([S.allTechniques(db), G.guideFor(db, user), teacher ? C.teacherClasses(db, user) : []]);
  const classes = await Promise.all(ownClasses.map(async (c) => ({ id: c.id, name: c.name, on: await C.classSupportsOf(db, user, c.id) })));
  const counts = D.situationCounts(book.report);
  const now = D.pickSituation(asked, counts);
  const shown = all
    ? [...library].sort((a, b) => ORDER[a.evidence] - ORDER[b.evidence])
    : now.techniques.flatMap((k) => library.filter((x) => D.techKey(x.title) === k));
  const tryKids = teacher ? null : book.kids.filter((k) => !book.busy.some((b) => b.id === k.id));
  const cards = shown.map((tq, i) => (
    <TechniqueCard key={`${all ? "all" : now.key}-${tq.id}`} tq={tq} notes={book.notes.get(tq.id)} open={!all && i === 0} classes={classes} tryKids={tryKids} busy={book.busy} />
  ));

  return (
    <Shell current="/techniques">
      <div className="gd-top">
        <div className="stack">
          <h1>{t(all ? "tg.all" : "tg.title")}</h1>
          <p className="muted">{t(all ? "tg.allLead" : "tg.lead")}</p>
        </div>
        <nav className="gd-tabs" aria-label={t("tg.views")}>
          <Link href="/techniques" aria-current={all ? undefined : "page"}>{t("tg.bySituation")}</Link>
          <Link href="/techniques?view=all" aria-current={all ? "page" : undefined}>{t("tg.all")}</Link>
        </nav>
      </div>

      {all ? (
        <>
          <section className="card gd-legend">
            <h2>{t("tg.evidenceHelp")}</h2>
            <ul>{EVIDENCE.map((e) => <li key={e}><EvidenceMark evidence={e} /><span>{t(`tg.ev.${e}`)}</span></li>)}</ul>
            <p className="muted small">{t("tg.evidenceTail")}</p>
          </section>
          <div className="gd-list">{cards}</div>
        </>
      ) : (
        <div className="gd">
          <nav className="gd-sits" aria-label={t("tg.situations")}>
            {D.SITUATIONS.map((x) => (
              <Link key={x.key} href={`/techniques?s=${x.key}`} scroll={false} aria-current={x.key === now.key ? "true" : undefined}>
                <span className="pic" aria-hidden="true"><Emoji e={x.icon} /></span>
                <span className="gd-sit-text">
                  <b>{t(`sit.${x.key}.title`)}</b>
                  {counts[x.key] > 0 && <small>{t("tg.inMarks", { n: counts[x.key] })}</small>}
                </span>
              </Link>
            ))}
          </nav>
          <div className="gd-answer" key={now.key}>
            <section className="card gd-lesson">
              <span className="eyebrow">{t("tg.lessonFirst")}</span>
              <h2>{t(`sit.${now.key}.title`)}</h2>
              <p>{t(`sit.${now.key}.why`)}</p>
              <ul>
                <li>{t(`sit.${now.key}.q1`)}</li>
                <li>{t(`sit.${now.key}.q2`)}</li>
              </ul>
              {counts[now.key] > 0 && <p className="small muted">{t("tg.fromMarks", { n: counts[now.key], total: book.report.explained })}</p>}
              {teacher && <Link className="btn" href={`/teacher/${now.tool}`}><I name={TOOL[now.tool].icon} /> {t(TOOL[now.tool].label)}</Link>}
            </section>
            <h2 className="gd-then">{t("tg.thenTechnique")}</h2>
            <div className="gd-list">{cards}</div>
          </div>
        </div>
      )}
    </Shell>
  );
}
