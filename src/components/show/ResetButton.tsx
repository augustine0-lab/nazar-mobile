"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

/** The reset asks once more: one stray tap must not empty the school before a show. */
export function ResetButton() {
  const { t } = useI18n();
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const id = setTimeout(() => setSure(false), 5000);
    return () => clearTimeout(id);
  }, [sure]);
  return (
    <button
      className={`btn ${sure ? "danger" : "quiet danger"}`}
      type="submit"
      onClick={(e) => {
        if (sure) return;
        e.preventDefault();
        setSure(true);
      }}
    >
      ↺ {t(sure ? "show.p.resetAsk" : "demo.page.reset")}
    </button>
  );
}
