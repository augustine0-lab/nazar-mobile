import { Emoji } from "@/components/ui/Emoji";
import type { PortraitSummary } from "@/db/schema";
import { PORTRAIT_MIN_SHOWN, PORTRAIT_QUESTIONS, portraitRows, type Shown } from "@/lib/domain";
import { getT } from "@/lib/i18n/server";

/** The finished portrait: how many different sets, how many «average pupils», and where the lesson needs a choice. */
export async function PortraitView({ summary, date }: { summary: PortraitSummary; date: string }) {
  const { t } = await getT();
  const { people, sets, average } = summary;
  const size = (n: Shown) => (n === "few" ? t("shelf.few", { n: PORTRAIT_MIN_SHOWN }) : n === "most" ? t("por.most") : String(n));
  // The bar follows the rounded groups too, so its length does not give away a small number.
  const share = (n: Shown) => (n === "few" ? 8 : n === "most" ? 92 : (n / people) * 100);
  const rows = portraitRows(summary);
  return (
    <>
      <section className="card por-top" aria-live="polite">
        <h2>{average === 0 ? t("por.none") : average < PORTRAIT_MIN_SHOWN ? t("por.fewAverage", { n: PORTRAIT_MIN_SHOWN, people }) : t("por.someAverage", { n: average, people })}</h2>
        <p>{t("por.setsLine", { sets, people })}</p>
        <p className="muted small">{t("por.averageIs")} {t("por.date", { date })}</p>
      </section>
      <section className="card">
        <h2>{t("por.easier")}</h2>
        <ul className="por-rows">
          {rows.map((r, i) => (
            <li key={r.key}>
              <div className="por-sides">
                <span><Emoji e={PORTRAIT_QUESTIONS[i].a} /> {t(`por.${r.key}.a`)} <b className="num">{size(r.a)}</b></span>
                <span><b className="num">{size(r.b)}</b> {t(`por.${r.key}.b`)} <Emoji e={PORTRAIT_QUESTIONS[i].b} /></span>
              </div>
              <div className="por-bar" aria-hidden="true"><i style={{ width: `${share(r.a)}%` }} /></div>
              {r.both && <span className="small">→ {t(`por.${r.key}.do`)}</span>}
            </li>
          ))}
        </ul>
        <p className="muted small">{t("por.notStyles")}</p>
      </section>
    </>
  );
}
