import Link from "next/link";
import { Shell } from "@/components/Shell";
import { ActionForm } from "@/components/ActionForm";
import { PortraitCount } from "@/components/inclusion/PortraitCount";
import { PortraitView } from "@/components/inclusion/PortraitView";
import { deletePortraitAction, finishPortraitAction, openPortraitAction } from "@/app/actions";
import { getDb } from "@/db";
import { requireUser } from "@/lib/session";
import { roomLink } from "@/lib/room-link";
import * as C from "@/lib/concept-services";
import * as Inc from "@/lib/inclusion-services";
import * as D from "@/lib/domain";
import { getT } from "@/lib/i18n/server";

/** «Среднего ученика нет»: everyone answers six questions on their phone, and the class sees how different it is. */
export default async function TeacherPortrait({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const user = await requireUser("TEACHER");
  const { lang, t } = await getT();
  const db = getDb();
  const classes = await C.teacherClasses(db, user);
  const asked = (await searchParams).class;
  const cls = classes.find((c) => c.id === asked) ?? classes[0];
  const p = cls ? await Inc.portraitOf(db, user, cls.id) : null;
  const link = p?.status === "OPEN" ? await roomLink(`/me/${p.code}`) : null;

  return (
    <Shell current="/teacher/class">
      <div className="stack" style={{ gap: 2 }}>
        <Link href={`/teacher/class${cls ? `?class=${cls.id}` : ""}`} className="small">← {t("udl.title")}</Link>
        <h1>{t("por.title")}{cls ? `: ${cls.name}` : ""}</h1>
      </div>
      {!cls ? (
        <p className="muted">{t("udl.noClass")}</p>
      ) : p?.status === "OPEN" && link ? (
        <>
          <section className="card shelf-door">
            <div className="shelf-qr" role="img" aria-label={t("por.qrLabel")} dangerouslySetInnerHTML={{ __html: link.qr }} />
            <div className="stack">
              <h2>{t("por.join")}</h2>
              <p>{t("shelf.joinHow")}</p>
              <p>{t("shelf.byHand", { address: link.door })} <b className="shelf-code num">{p.code}</b></p>
              <PortraitCount classId={cls.id} initial={p.people} />
              <p className="muted small">{t("por.privacy")}</p>
            </div>
          </section>
          <div className="row">
            <ActionForm action={finishPortraitAction}>
              <input type="hidden" name="classId" value={cls.id} />
              <button className="btn primary" type="submit" data-show="por-show">{t("por.show")}</button>
            </ActionForm>
            <ActionForm action={deletePortraitAction}>
              <input type="hidden" name="classId" value={cls.id} />
              <button className="btn quiet" type="submit">{t("por.cancel")}</button>
            </ActionForm>
          </div>
        </>
      ) : (
        <>
          {p?.status === "DONE" && (
            <>
              <PortraitView summary={p.summary} date={D.formatStamp(p.date, lang)} />
              <Link className="btn primary" style={{ alignSelf: "flex-start" }} href={`/teacher/crash-test?class=${cls.id}`}>{t("por.toCrash")}</Link>
            </>
          )}
          <section className="card">
            <p>{t("por.lead")}</p>
            {!p && <p className="muted small">{t("por.notStyles")}</p>}
            <div className="row">
              <ActionForm action={openPortraitAction}>
                <input type="hidden" name="classId" value={cls.id} />
                <button className={`btn ${p ? "" : "primary"}`} type="submit" data-show="por-again">{t(p ? "por.again" : "por.start")}</button>
              </ActionForm>
              {p && (
                <ActionForm action={deletePortraitAction}>
                  <input type="hidden" name="classId" value={cls.id} />
                  <button className="btn quiet" type="submit">{t("por.delete")}</button>
                </ActionForm>
              )}
            </div>
          </section>
        </>
      )}
    </Shell>
  );
}
