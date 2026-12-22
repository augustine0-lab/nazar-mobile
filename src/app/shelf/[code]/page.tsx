import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { ShelfPupil } from "@/components/inclusion/ShelfPupil";
import { getDb } from "@/db";
import { shelfOpen } from "@/lib/inclusion-services";
import { getT } from "@/lib/i18n/server";

export async function generateMetadata() {
  return { title: `${(await getT()).t("shelf.title")} · Nazar`, robots: { index: false } };
}

/** The shelf in a pupil's hands: no login, no name, no questions about why. */
export default async function Shelf({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!(await shelfOpen(getDb(), code))) redirect(`/shelf?code=${encodeURIComponent(code)}`);
  return (
    <main className="shelf-page child">
      <div className="row between"><span className="eyebrow">Nazar</span><LangSwitch /></div>
      <ShelfPupil code={code} />
    </main>
  );
}
