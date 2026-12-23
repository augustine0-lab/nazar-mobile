import { redirect } from "next/navigation";
import { Remote } from "@/components/show/Remote";
import { demoEnabled } from "@/lib/demo-mode";
import { dictionary, isLang } from "@/lib/i18n";
import { getLang, getT } from "@/lib/i18n/server";
import { SHOW_CODE_RE, showHub } from "@/lib/show/hub";

export async function generateMetadata() {
  return { title: `${(await getT()).t("show.remote")} · Nazar`, robots: { index: false } };
}

/** The remote on a speaker's phone. The language comes with the QR code, so it is the one of the stage. */
export default async function RemotePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ l?: string }> }) {
  if (!demoEnabled()) redirect("/login");
  const { code } = await params;
  const { l } = await searchParams;
  const lang = isLang(l) ? l : await getLang();
  const texts = Object.fromEntries(Object.entries(dictionary(lang)).filter(([k]) => k.startsWith("show.")));
  return <Remote code={code} initial={SHOW_CODE_RE.test(code) ? showHub().state(code) : null} lang={lang} texts={texts} />;
}
