import { Emoji } from "@/components/ui/Emoji";
import { BrandMark, I } from "@/components/ui/Icon";
import Link from "next/link";
import { cookies } from "next/headers";
import { Flash } from "@/components/Flash";
import { LangSwitch } from "@/components/LangSwitch";
import { ReadyCheck } from "@/components/show/ReadyCheck";
import { ResetButton } from "@/components/show/ResetButton";
import { demoLoginAction, resetDemoAction, startShowAction } from "@/app/actions";
import { getDb } from "@/db";
import { geminiKey } from "@/lib/ai/gemini";
import { SHELF_PEOPLE } from "@/lib/domain";
import { demoEnabled } from "@/lib/demo-mode";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { demoFresh } from "@/lib/show/fresh";
import { showHub } from "@/lib/show/hub";
import { routeMinutes } from "@/lib/show/scenario";

export async function generateMetadata() {
  return { title: `${(await getT()).t("demo.page.title")} · Nazar` };
}

const ADULTS: [string, string, MsgKey][] = [
  ["aigul", "👩‍🏫", "demo.teacher"],
  ["nurlan", "👨‍🏫", "demo.teacher2"],
  ["gulnar", "👩", "demo.parent"],
  ["erlan", "👨", "demo.parent2"],
  ["dana", "👩", "demo.parent3"],
  ["saule", "🧑‍⚕️", "demo.psych"],
  ["admin", "🏫", "demo.admin"],
];
const KIDS: [string, string, MsgKey][] = [
  ["miras", "🧒", "demo.student"],
  ["aliya", "👧", "demo.student2"],
  ["sanzhar", "👦", "demo.student3"],
];

/** The start of a show: the ready-made one on the stage, or any role with one click. */
export default async function DemoPage() {
  const { t, L } = await getT();
  const flash = (await cookies()).get("nazar_flash")?.value;
  if (!demoEnabled())
    return (
      <main className="page demo-page">
        <h1>{t("demo.page.title")}</h1>
        <section className="card"><p>{t("demo.page.off")}</p><Link href="/login">{t("demo.page.toLogin")}</Link></section>
      </main>
    );
  const db = getDb();
  const [people, fresh] = await Promise.all([db.query.users.findMany({ columns: { login: true, name: true } }), demoFresh(db)]);
  const busy = showHub().live() !== null;
  const names = new Map(people.map((p) => [p.login, L(p.name)]));
  const who = ([login, icon, label]: [string, string, MsgKey]) => (
    <form key={login} action={demoLoginAction}>
      <input type="hidden" name="login" value={login} />
      <button className="demo-role" type="submit">
        <span aria-hidden="true"><Emoji e={icon} /></span>
        <span><b>{names.get(login) ?? login}</b><br /><span className="muted small">{t(label)} · {login}</span></span>
      </button>
    </form>
  );
  const route = (id: "full" | "short") => (
    <label className="demo-route">
      <input type="radio" name="route" value={id} defaultChecked={id === "full"} />
      <span><b>{t(`show.p.${id}`)}</b> <span className="pill num">{t("show.min", { n: routeMinutes(id) })}</span><br /><span className="muted small">{t(`show.p.${id}Lead`)}</span></span>
    </label>
  );
  return (
    <main className="page demo-page">
      <div className="row between">
        <div className="row" style={{ gap: 12 }}><BrandMark size={36} /><h1>{t("demo.page.title")}</h1></div>
        <LangSwitch />
      </div>

      {busy && <p className="msg demo-busy" role="status">{t("show.p.busy")}</p>}

      <div className="demo-top">
        <section className="card demo-start">
          <p>{t("show.p.lead")}</p>
          <form action={startShowAction} className="stack">
            <fieldset className="demo-routes" disabled={busy}>
              <legend>{t("show.p.route")}</legend>
              {route("full")}
              {route("short")}
            </fieldset>
            <label className="check">
              <input type="checkbox" name="fresh" defaultChecked disabled={busy} />
              <span>{t("show.p.fresh")}<br /><span className="muted small">{t("show.p.freshHint")}</span></span>
            </label>
            <label className="demo-people">
              <span>{t("show.p.people")}<br /><span className="muted small">{t("show.p.peopleHint")}</span></span>
              <input type="number" name="people" min={SHELF_PEOPLE.min} max={SHELF_PEOPLE.max} defaultValue={SHELF_PEOPLE.default} required disabled={busy} />
            </label>
            <button className="btn primary demo-go" type="submit" disabled={busy}><I name="play" /> {t("show.begin")}</button>
          </form>
        </section>
        <section className="card">
          <h2>{t("show.p.ready")}</h2>
          <ReadyCheck fresh={fresh} ai={geminiKey() !== null} />
          <p className="muted small">{t("show.keys")}</p>
        </section>
      </div>

      <section className="card">
        <h2>{t("show.p.roles")}</h2>
        <p className="muted">{t("demo.page.lead")}</p>
        <h3>{t("demo.page.adults")}</h3>
        <div className="demo-grid">{ADULTS.map(who)}</div>
        <h3>{t("demo.page.kids")}</h3>
        <div className="demo-grid">{KIDS.map(who)}</div>
        <Link href="/login">{t("demo.page.toLogin")}</Link>
      </section>

      {!busy && (
        <form action={resetDemoAction} className="stack">
          <div><ResetButton /></div>
          <p className="muted small">{t("demo.page.resetHint")}</p>
        </form>
      )}
      <Flash value={flash ? decodeURIComponent(flash) : null} />
    </main>
  );
}
