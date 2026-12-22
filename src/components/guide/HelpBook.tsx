"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { I, type IconName } from "@/components/ui/Icon";
import { matches } from "@/lib/domain/guide";
import { useI18n } from "@/lib/i18n/client";

export interface HelpItem {
  id: string;
  q: string;
  a: string[];
  /** Other words people look for. */
  words?: string;
  link?: { href: string; label: string };
  sources?: { label: string; url: string | null }[];
}
export interface HelpGroup {
  id: string;
  title: string;
  icon: IconName;
  items: HelpItem[];
}

/** Questions and answers with a search over both. `children` is what the page shows when nobody is searching. */
export function HelpBook({ groups, children }: { groups: HelpGroup[]; children: React.ReactNode }) {
  const { t } = useI18n();
  const id = useId();
  const [text, setText] = useState("");
  const query = text.trim();
  const found = groups
    .map((g) => ({ ...g, items: query ? g.items.filter((x) => matches([x.q, ...x.a, x.words ?? ""].join(" "), query)) : g.items }))
    .filter((g) => g.items.length > 0);
  const n = found.reduce((a, g) => a + g.items.length, 0);

  return (
    <>
      <div className="hp-search" role="search">
        <label htmlFor={id} className="sr-only">{t("help.search")}</label>
        <I name="search" />
        <input id={id} type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("help.placeholder")} autoComplete="off" />
      </div>
      <p className={query ? "muted" : "sr-only"} role="status">{query ? (n ? t("help.found", { n }) : t("help.none")) : ""}</p>
      {!query && children}
      {n > 0 && (
        <div className="hp-groups">
          {found.map((g) => (
            <section key={g.id} className="card" aria-labelledby={`hp-${g.id}`}>
              <h2 id={`hp-${g.id}`}><I name={g.icon} /> {g.title}</h2>
              <div className="hp-list">
                {/* A new key while searching: a short list of answers opens by itself and closes again afterwards. */}
                {g.items.map((x) => <Answer key={`${x.id}-${query && n <= 3 ? "open" : ""}`} item={x} open={Boolean(query) && n <= 3} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

function Answer({ item, open }: { item: HelpItem; open: boolean }) {
  const { t } = useI18n();
  if (!item.a.length && item.link) return <Link className="hp-jump" href={item.link.href}>{item.q}<span className="gd-chev" aria-hidden="true" /></Link>;
  return (
    <details open={open}>
      <summary>{item.q}<span className="gd-chev" aria-hidden="true" /></summary>
      <div className="hp-body">
        {item.a.map((p, i) => <p key={i}>{p}</p>)}
        {item.sources && (
          <p className="muted small">
            {t("help.sources")}: {item.sources.map((s, i) => (
              <span key={s.label}>{i > 0 && ", "}{s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a> : s.label}</span>
            ))}
          </p>
        )}
        {item.link && <Link className="btn" href={item.link.href}>{item.link.label} <span aria-hidden="true">→</span></Link>}
      </div>
    </details>
  );
}
