import { redirect } from "next/navigation";
import { Stage } from "@/components/show/Stage";
import { demoEnabled } from "@/lib/demo-mode";
import { getT } from "@/lib/i18n/server";
import { roomLink } from "@/lib/room-link";
import { SHOW_CODE_RE, showHub } from "@/lib/show/hub";
import { newShow } from "@/lib/show/state";
import { SHELF_PEOPLE } from "@/lib/domain";

export async function generateMetadata() {
  return { title: `${(await getT()).t("show.stage")} · Nazar`, robots: { index: false } };
}

/** The stage for the projector. Opened by «Начать показ» on /demo. */
export default async function StagePage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  if (!demoEnabled()) redirect("/login");
  const { show } = await searchParams;
  if (!show || !SHOW_CODE_RE.test(show)) redirect("/demo");
  const { lang } = await getT();
  const [remote, demo] = await Promise.all([roomLink(`/demo/remote/${show}?l=${lang}`), roomLink("/demo")]);
  // After a restart the server has forgotten the show; the stage remembers it and brings it back (see Stage).
  const state = showHub().state(show) ?? newShow("full", SHELF_PEOPLE.default);
  return <Stage code={show} initial={state} remoteQr={remote.qr} remoteUrl={remote.door} tryQr={demo.qr} tryUrl={demo.door} />;
}
