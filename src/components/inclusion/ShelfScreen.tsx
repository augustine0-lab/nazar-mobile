"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Emoji } from "@/components/ui/Emoji";
import { SHELF_MIN_SHOWN, SHELF_SUPPORTS, type ShelfCount } from "@/lib/domain";
import { useI18n } from "@/lib/i18n/client";

interface State { people: number; counts: ShelfCount[] }
const EVERY_MS = 2500;

/** What the class took, live. When a third took the same support, the advice is about the task, not the children. */
export function ShelfScreen({ classId, initial }: { classId: string; initial: State }) {
  const { t } = useI18n();
  const router = useRouter();
  const [state, setState] = useState(initial);
  useEffect(() => setState(initial), [initial]);

  useEffect(() => {
    const id = setInterval(async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`/api/shelf?class=${classId}`, { cache: "no-store" });
        if (!res.ok) return;
        const next = ((await res.json()) as { state: State | null }).state;
        // The shelf ran out or was closed on another screen: show the start form again.
        if (next) setState(next);
        else router.refresh();
      } catch {
        // No connection for a moment: the last numbers stay, the next try comes soon.
      }
    }, EVERY_MS);
    return () => clearInterval(id);
  }, [classId, router]);

  const all = state.counts.filter((c) => c.forAll);
  return (
    <section className="card" aria-live="polite">
      <h2>{t("shelf.taken")}</h2>
      <ul className="shelf-grid">
        {state.counts.map((c) => (
          <li key={c.support} className={c.forAll ? "for-all" : ""}>
            <span className="pic" aria-hidden="true"><Emoji e={SHELF_SUPPORTS.find((s) => s.key === c.support)!.icon} /></span>
            <span>{t(`shelf.${c.support}`)}</span>
            <b className="num">{c.n === null ? t("shelf.few", { n: SHELF_MIN_SHOWN }) : c.n}</b>
          </li>
        ))}
      </ul>
      {all.map((c) => (
        <div key={c.support} className="shelf-alert">
          <b>{t("shelf.notKids")}</b>
          <span>{t("shelf.third", { support: t(`shelf.${c.support}`), n: c.n ?? 0, people: state.people })} {t(`shelf.${c.support}.all`)}</span>
        </div>
      ))}
    </section>
  );
}
