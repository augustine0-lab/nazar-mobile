import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { PortraitAsk } from "@/components/inclusion/PortraitAsk";
import { getDb } from "@/db";
import { portraitOpen } from "@/lib/inclusion-services";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: `${(await getT()).t("por.join")} · Nazar`, robots: { index: false } };
}

/** Six questions about what makes work easier: no login, no name. */
export default async function Me({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!(await portraitOpen(getDb(), code))) redirect(`/me?code=${encodeURIComponent(code)}`);
  return (
    <main className="shelf-page child">
      <div className="row between"><span className="eyebrow">Nazar</span><LangSwitch /></div>
      <PortraitAsk code={code} />
    </main>
  );
}
