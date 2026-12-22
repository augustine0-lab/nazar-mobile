import Link from "next/link";
import { Emoji } from "@/components/ui/Emoji";
import { I } from "@/components/ui/Icon";
import type { Evidence, techniques } from "@/db/schema";
import { TECH_ICON, UDL_SUPPORTS, isUdlSupport, techKey } from "@/lib/domain";
import type { GuideKid, TechniqueNotes } from "@/lib/guide-services";
import type { MsgKey } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { ClassSupport } from "./ClassSupport";

const LEVEL: Record<Evidence, number> = { STRONG: 3, MODERATE: 2, PRACTICE: 1 };

/** How well a technique is studied: three marks and the words. */
export async function EvidenceMark({ evidence }: { evidence: Evidence }) {
  const { t } = await getT();
  return (
    <span className="gd-ev">
      <span className="gd-ev-dots" aria-hidden="true">{[1, 2, 3].map((n) => <i key={n} className={n <= LEVEL[evidence] ? "on" : undefined} />)}</span>
      {t(`ev.${evidence}`)}
    </span>
  );
}

const NOTE_CLASS = { keep: "good", running: "star", inPlan: "", drop: "" } as const;

/** One technique: closed it says what it is and whose it is, open it says what to do, what to say and what to avoid. */
export async function TechniqueCard({ tq, notes, open, classes, tryKids, busy }: {
  tq: typeof techniques.$inferSelect;
  notes?: TechniqueNotes;
  open?: boolean;
  /** The teacher's classes with their class-wide supports; empty for the psychologist. */
  classes: { id: string; name: string; on: Set<string> }[];
  /** Children the psychologist can start a trial with; null for the teacher. */
  tryKids: GuideKid[] | null;
  busy: GuideKid[];
}) {
  const { t, L } = await getT();
  const key = techKey(tq.title);
  const support = UDL_SUPPORTS.find((s) => s.key === tq.classSupport && isUdlSupport(s.key));
  const kidsToTry = tryKids?.filter((k) => !notes?.keep.some((x) => x.id === k.id)) ?? [];
  // A child whose trial says more than «в плане» is named once.
  const inPlan = notes?.inPlan.filter((k) => ![...notes.keep, ...notes.running].some((x) => x.id === k.id)) ?? [];
  const badges = [["keep", notes?.keep ?? []], ["running", notes?.running ?? []], ["inPlan", inPlan], ["drop", notes?.drop ?? []]] as const;
  const names = (kids: GuideKid[]) => kids.map((k) => k.name).join(", ");
  return (
    <details className="gd-tech" open={open}>
      <summary>
        <span className="pic" aria-hidden="true"><Emoji e={key ? TECH_ICON[key] : "📌"} /></span>
        <span className="gd-tech-head">
          <h3>{L(tq.title)}</h3>
          <span className="row" style={{ gap: 8 }}>
            <EvidenceMark evidence={tq.evidence} />
            {badges.map(([k, kids]) => kids.length > 0 && <span key={k} className={`pill ${NOTE_CLASS[k]}`}>{t(`tg.${k}`, { names: names(kids) })}</span>)}
          </span>
        </span>
        <span className="gd-chev" aria-hidden="true" />
      </summary>
      <div className="gd-tech-body">
        {key ? (
          <>
            <div className="gd-how">
              <h4>{t("tg.how")}</h4>
              <ol>{[1, 2, 3].map((n) => <li key={n}>{t(`tg.${key}.${n}` as MsgKey)}</li>)}</ol>
            </div>
            <div className="gd-side">
              <figure className="gd-say">
                <figcaption>{t("tg.say")}</figcaption>
                <blockquote>«{t(`tg.${key}.say`)}»</blockquote>
              </figure>
              <div>
                <h4>{t("tg.mind")}</h4>
                <p>{t(`tg.${key}.mind`)}</p>
              </div>
            </div>
          </>
        ) : (
          <p>{L(tq.body)}</p>
        )}
        <div className="gd-know small">
          {key && <p><b>{t("tg.know")}.</b> {t(`tg.${key}.fact`)}</p>}
          {tq.source && <p className="muted">{t("tech.source", { src: L(tq.source) })}</p>}
        </div>
        {tryKids ? (
          (kidsToTry.length > 0 || busy.length > 0) && (
            <div className="gd-act">
              {kidsToTry.length > 0 && (
                <div className="row">
                  <b>{t("tg.tryWith")}:</b>
                  {kidsToTry.map((k) => <Link key={k.id} className="btn" href={`/psych/student/${k.id}?technique=${tq.id}#trial`}>{k.name}</Link>)}
                </div>
              )}
              {busy.length > 0 && <p className="muted small">{t("tg.busy", { names: names(busy) })}</p>}
            </div>
          )
        ) : support ? (
          classes.length > 0 && (
            <div className="gd-act">
              <div className="row">{classes.map((c) => <ClassSupport key={c.id} classId={c.id} className={c.name} support={support.key} initial={c.on.has(support.key)} />)}</div>
              <p className="muted small"><I name="classForAll" /> {t("tg.classWhat", { support: t(`udl.${support.key}.title`) })}</p>
            </div>
          )
        ) : (
          <p className="gd-act muted small">{t("udl.individual")}</p>
        )}
      </div>
    </details>
  );
}
