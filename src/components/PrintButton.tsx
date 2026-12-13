"use client";

import { I } from "@/components/ui/Icon";
import { useI18n } from "@/lib/i18n/client";
import { nativePrint } from "@/lib/native-bridge";

export function PrintButton() {
  const { t } = useI18n();
  const handlePrint = () => {
    if (!nativePrint(document.title || "Nazar")) {
      window.print();
    }
  };
  return (
    <div className="stack no-print">
      <button className="btn primary" type="button" onClick={handlePrint}><I name="print" /> {t("rp.print")}</button>
      <p className="muted small">{t("rp.printHint")}</p>
    </div>
  );
}
