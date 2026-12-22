import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { getDb } from "@/db";
import { portraitOpen } from "@/lib/inclusion-services";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: `${(await getT()).t("por.join")} · Nazar` };
}

/** Typing the number by hand, for a phone that cannot read the QR code. Open without a login. */
export default async function MeDoor({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { t } = await getT();
  const code = (await searchParams).code?.replace(/\D/g, "");
  if (code && (await portraitOpen(getDb(), code))) redirect(`/me/${code}`);
  return (
    <main className="login">
      <form className="card child" action="/me">
        <div className="row between"><h1>{t("por.join")}</h1><LangSwitch /></div>
        <label className="stack" style={{ gap: 4 }}>
          {t("shelf.typeCode")}
          <input name="code" inputMode="numeric" autoComplete="off" pattern="\d{6}" maxLength={6} required autoFocus />
        </label>
        {code !== undefined && <p className="msg err" role="alert">{t("por.noSuch")}</p>}
        <button className="btn primary" type="submit">{t("shelf.enter")}</button>
      </form>
    </main>
  );
}
