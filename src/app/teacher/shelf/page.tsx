import { I } from "@/components/ui/Icon";
import Link from "next/link";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { Shell } from "@/components/Shell";
import { ActionForm } from "@/components/ActionForm";
import { ShelfScreen } from "@/components/inclusion/ShelfScreen";
import { clearShelfAction, closeShelfAction, openShelfAction } from "@/app/actions";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import * as C from "@/lib/concept-services";
import * as Inc from "@/lib/inclusion-services";
import * as D from "@/lib/domain";
import { getT } from "@/lib/i18n/server";

/** The address people in the room open: the one the teacher uses now. */
async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** «Полка поддержек» for the projector: the QR code, and what the class took, without names. */
export default async function TeacherShelf({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const user = await requireUser("TEACHER");
  const { t } = await getT();
  const db = getDb();
  const classes = await C.teacherClasses(db, user);
  const asked = (await searchParams).class;
  const cls = classes.find((c) => c.id === asked) ?? classes[0];
  const shelf = cls ? await Inc.shelfOf(db, user, cls.id) : null;
  const state = shelf ? await Inc.shelfState(db, user, cls.id) : null;
  const url = shelf ? `${await origin()}/shelf/${shelf.code}` : "";
  // Drawn here, on our server: the address goes to no outside service.
  const qr = shelf ? await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) : "";

  return (
    <Shell current="/teacher/class">
      <div className="stack" style={{ gap: 2 }}>
        <Link href={`/teacher/class${cls ? `?class=${cls.id}` : ""}`} className="small">← {t("udl.title")}</Link>
        <h1>{t("shelf.title")}{cls ? `: ${cls.name}` : ""}</h1>
      </div>
      {!cls ? (
        <p className="muted">{t("udl.noClass")}</p>
      ) : shelf && state ? (
        <>
          <section className="card shelf-door">
            <div className="shelf-qr" role="img" aria-label={t("shelf.qrLabel")} dangerouslySetInnerHTML={{ __html: qr }} />
            <div className="stack">
              <h2>{t("shelf.join")}</h2>
              <p>{t("shelf.joinHow")}</p>
              <p>{t("shelf.byHand", { address: url.replace(/^https?:\/\//, "").replace(/\/\d+$/, "") })} <b className="shelf-code num">{shelf.code}</b></p>
              <p className="muted small">{t("shelf.privacy", { min: D.SHELF_MIN_SHOWN })}</p>
            </div>
          </section>
          <ShelfScreen classId={cls.id} initial={state} />
          <div className="row no-print">
            <ActionForm action={clearShelfAction}>
              <input type="hidden" name="classId" value={cls.id} />
              <button className="btn primary" type="submit">{t("shelf.nextTask")}</button>
            </ActionForm>
            <ActionForm action={closeShelfAction}>
              <input type="hidden" name="classId" value={cls.id} />
              <button className="btn quiet" type="submit">{t("shelf.close")}</button>
            </ActionForm>
          </div>
        </>
      ) : (
        <section className="card">
          <p>{t("shelf.lead")}</p>
          <ActionForm action={openShelfAction} className="stack">
            <input type="hidden" name="classId" value={cls.id} />
            <label className="stack" style={{ gap: 4 }}>
              {t("shelf.people")}
              <input type="number" name="people" min={D.SHELF_PEOPLE.min} max={D.SHELF_PEOPLE.max} defaultValue={D.SHELF_PEOPLE.default} required style={{ maxWidth: 140 }} />
            </label>
            <button className="btn primary" type="submit" style={{ alignSelf: "flex-start" }}>{t("shelf.start")}</button>
          </ActionForm>
        </section>
      )}
      {cls && <p><Link href="/teacher/shelf/cards"><I name="print" /> {t("shelf.cards")}</Link></p>}
    </Shell>
  );
}
