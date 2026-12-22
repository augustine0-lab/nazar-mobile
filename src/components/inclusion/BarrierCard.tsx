"use client";

import { Emoji } from "@/components/ui/Emoji";
import { BARRIER_ICON, type BarrierReport } from "@/lib/domain";
import { useI18n } from "@/lib/i18n/client";

/** What got in the way of the lessons, and what to change in the lesson. Seen by the teacher and the psychologist. */
export function BarrierCard({ report }: { report: BarrierReport }) {
  const { t } = useI18n();
  const top = report.barriers[0];
  return (
    <div className="stack">
      <p className="muted small">{t("br.lead")}</p>
      {!top ? (
        <p className="muted">{t("br.empty")}</p>
      ) : (
        <>
          <p className="br-top">{t(`br.top.${top.barrier}`, { n: top.n, total: report.explained })}</p>
          <ul className="br-list">
            {report.barriers.map(({ barrier, n }) => (
              <li key={barrier}>
                <span aria-hidden="true"><Emoji e={BARRIER_ICON[barrier]} /></span>
                <span className="stack" style={{ gap: 4 }}>
                  <span className="row between"><b>{t(`why.${barrier}`)}</b><span className="num">{t("br.of", { n, total: report.explained })}</span></span>
                  <span className="bar" aria-hidden="true"><i style={{ width: `${(n / report.explained) * 100}%` }} /></span>
                  <span className="small">{t(`br.fix.${barrier}`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {report.excused > 0 && <p className="msg ok">{t("br.excused", { n: report.excused, total: report.no })}</p>}
      <p className="muted small">{t("why.private")}</p>
    </div>
  );
}
