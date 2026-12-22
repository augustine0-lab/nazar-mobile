import Link from "next/link";
import { Shell } from "@/components/Shell";
import { HelpBook, type HelpGroup } from "@/components/guide/HelpBook";
import { InstallCard } from "@/components/pwa/InstallApp";
import { I } from "@/components/ui/Icon";
import type { Role } from "@/db/schema";
import * as D from "@/lib/domain";
import type { MsgKey } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/lib/session";

/** What the button under an answer says: the name of the page it opens. */
const PAGE_NAME: Record<string, MsgKey> = {
  "/teacher": "nav.myClass", "/teacher/crash-test": "crash.open", "/teacher/shelf": "shelf.open", "/teacher/portrait": "por.open", "/teacher/read": "read.open",
  "/parent": "nav.today", "/parent/plan": "nav.planConsent", "/parent/rewards": "nav.rewards", "/parent/homework": "nav.homework",
  "/psych": "nav.myKids", "/techniques": "nav.techniques", "/chat": "nav.chat", "/admin": "nav.school",
};

/** «Справка»: the reader's first steps, how to do things in Nazar, and short answers about ADHD with sources. */
export default async function HelpPage() {
  const user = await requireUser("TEACHER", "PARENT", "PSYCHOLOGIST", "ADMIN");
  const { t } = await getT();
  const role = user.role as Exclude<Role, "STUDENT">;
  const source = (k: D.SourceKey) => t(`src.${k}`);
  // «Gaastra и соавт. (2016)»: the reference up to the year.
  const short = (k: D.SourceKey) => source(k).slice(0, source(k).indexOf(")") + 1);
  const items = (list: readonly D.HelpTopic[]): HelpGroup["items"] =>
    D.topicsFor(list, role).map((x) => ({
      id: x.id,
      q: t(`help.${x.id}.q` as MsgKey),
      a: Array.from({ length: x.n }, (_, i) => t(`help.${x.id}.${i + 1}` as MsgKey)),
      words: x.words,
      link: x.href ? { href: x.href, label: t(PAGE_NAME[x.href.split("#")[0]]) } : undefined,
      sources: x.sources?.map((k) => ({ label: short(k), url: D.SOURCES[k] })),
    }));
  const groups: HelpGroup[] = [
    { id: "how", title: t("help.how"), icon: "window", items: items(D.HELP_HOW) },
    { id: "about", title: t("help.about"), icon: "book", items: items(D.HELP_ABOUT) },
  ];
  if (role === "TEACHER" || role === "PSYCHOLOGIST")
    groups.push({ id: "lesson", title: t("help.onLesson"), icon: "techniques", items: D.SITUATIONS.map((s) => ({ id: s.key, q: t(`sit.${s.key}.title`), a: [], link: { href: `/techniques?s=${s.key}`, label: "" } })) });

  return (
    <Shell current="/help">
      <h1>{t("help.title")}</h1>
      <HelpBook groups={groups}>
        <section aria-labelledby="hp-start" className="stack">
          <h2 id="hp-start">{t("help.start")}</h2>
          <ol className="hp-start">
            {D.HELP_START[role].map((href, i) => (
              <li key={href}>
                <Link href={href}>
                  <b><span className="num" aria-hidden="true">{i + 1}</span>{t(`help.go.${role}.${i + 1}.t` as MsgKey)}</b>
                  <span className="muted small">{t(`help.go.${role}.${i + 1}.b` as MsgKey)}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      </HelpBook>
      <section className="card">
        <h2><I name="user" /> {t("help.doctor.title")}</h2>
        <p>{t("help.doctor.1")}</p>
        <p>{t("help.doctor.2")}</p>
      </section>
      <InstallCard />
      <details className="card hp-sources">
        <summary><h2>{t("help.sources")}</h2><span className="gd-chev" aria-hidden="true" /></summary>
        <ul className="stack small">
          {D.SOURCE_KEYS.map((k) => {
            const url = D.SOURCES[k];
            return <li key={k}>{url ? <a href={url} target="_blank" rel="noreferrer">{source(k)}</a> : source(k)}</li>;
          })}
        </ul>
      </details>
    </Shell>
  );
}
