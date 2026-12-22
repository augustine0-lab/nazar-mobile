import Link from "next/link";
import { Shell } from "@/components/Shell";
import { PrintButton } from "@/components/PrintButton";
import { Emoji } from "@/components/ui/Emoji";
import { requireUser } from "@/lib/session";
import { SHELF_SUPPORTS } from "@/lib/domain";
import { getT } from "@/lib/i18n/server";

/** The same shelf on paper, for a class without phones. */
export default async function ShelfCards() {
  await requireUser("TEACHER");
  const { t } = await getT();
  return (
    <Shell current="/teacher/class">
      <div className="stack no-print" style={{ gap: 2 }}>
        <Link href="/teacher/shelf" className="small">← {t("shelf.title")}</Link>
        <h1>{t("shelf.cards")}</h1>
        <p className="muted">{t("shelf.cardsLead")}</p>
      </div>
      <PrintButton />
      <div className="shelf-cards">
        {SHELF_SUPPORTS.map((s) => (
          <div key={s.key} className="shelf-card">
            <span className="pic"><Emoji e={s.icon} /></span>
            <b>{t(`shelf.${s.key}`)}</b>
            <span>{t(`shelf.${s.key}.1`)}</span>
          </div>
        ))}
      </div>
    </Shell>
  );
}
