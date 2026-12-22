"use client";

import { useState, useTransition } from "react";
import { setClassSupportAction } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { useI18n } from "@/lib/i18n/client";

/** «Сделать для всего класса»: the same switch as in «Класс для всех», right next to the technique. */
export function ClassSupport({ classId, className, support, initial }: { classId: string; className: string; support: string; initial: boolean }) {
  const { t } = useI18n();
  const [on, setOn] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toggle = () => {
    const next = !on;
    setOn(next);
    setError(null);
    start(async () => {
      const res = await setClassSupportAction(classId, support, next);
      if (res?.error) {
        setOn(!next);
        setError(res.error);
      }
    });
  };
  return (
    <>
      <button type="button" className={`btn ${on ? "gd-on" : "primary"}`} aria-pressed={on} disabled={pending} onClick={toggle}>
        <Icon name={on ? "check" : "kids"} className="ico-inline" /> {t(on ? "tg.classOn" : "tg.classOff", { class: className })}
      </button>
      {error && <p className="msg err" role="alert">{error}</p>}
    </>
  );
}
