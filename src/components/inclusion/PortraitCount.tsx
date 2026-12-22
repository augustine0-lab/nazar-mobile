"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PORTRAIT_MIN_PEOPLE } from "@/lib/domain";
import { useI18n } from "@/lib/i18n/client";

const EVERY_MS = 2500;

/** How many people answered so far. What they answered stays hidden until the teacher shows the whole portrait. */
export function PortraitCount({ classId, initial }: { classId: string; initial: number }) {
  const { t } = useI18n();
  const router = useRouter();
  const [people, setPeople] = useState(initial);

  useEffect(() => {
    const id = setInterval(async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`/api/portrait?class=${classId}`, { cache: "no-store" });
        if (!res.ok) return;
        const next = ((await res.json()) as { people: number | null }).people;
        // Finished or closed on another screen.
        if (next === null) router.refresh();
        else setPeople(next);
      } catch {
        // No connection for a moment: the next try comes soon.
      }
    }, EVERY_MS);
    return () => clearInterval(id);
  }, [classId, router]);

  return (
    <p className="por-count" aria-live="polite">
      {t("por.answered")} <b className="num">{people}</b>
      {people < PORTRAIT_MIN_PEOPLE && <span className="muted small"> {t("por.need", { min: PORTRAIT_MIN_PEOPLE })}</span>}
    </p>
  );
}
