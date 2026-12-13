"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Role } from "@/db/schema";
import { getMobileNav, isNavActive, isOverflowActive } from "@/lib/mobile-nav";
import { CLOSE_SHEET_EVENT, triggerHaptic } from "@/lib/native-bridge";
import { useI18n } from "@/lib/i18n/client";
import { Icon } from "@/components/ui/Icon";

type BottomNavProps = {
  role: Role;
  current: string;
  unreadChat: number;
  demoOn: boolean;
  adult: boolean;
};

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function BottomNav({ role, current, unreadChat, demoOn, adult }: BottomNavProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const wasOpenRef = useRef(false);
  const { primary, overflow } = getMobileNav(role);
  const moreActive = isOverflowActive(role, current);

  useEffect(() => {
    setOpen(false);
  }, [current]);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const first = sheetRef.current?.querySelector<HTMLElement>(FOCUSABLE);
      first?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      if (e.key === "Tab" && sheetRef.current) {
        const nodes = [...sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
        if (!nodes.length) return;
        const first = nodes[0]!;
        const last = nodes[nodes.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const onNativeBack = (e: Event) => {
      e.preventDefault();
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(CLOSE_SHEET_EVENT, onNativeBack);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(CLOSE_SHEET_EVENT, onNativeBack);
    };
  }, [open]);

  return (
    <>
      <nav className="bottom-nav no-print" aria-label={t("nav.sections")}>
        {primary.map((item) => {
          const active = isNavActive(item.href, current);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="bottom-tab"
              aria-current={active ? "page" : undefined}
              onClick={() => triggerHaptic("light")}
            >
              <span className="bottom-tab-ico">
                <Icon name={item.icon} />
                {item.href === "/chat" && unreadChat > 0 && (
                  <span className="badge" aria-label={t("chat.unread", { n: unreadChat })}>
                    {unreadChat}
                  </span>
                )}
              </span>
              <span className="bottom-tab-lbl">{t(item.label)}</span>
            </Link>
          );
        })}

        {overflow.length > 0 && (
          <button
            ref={triggerRef}
            type="button"
            className="bottom-tab"
            aria-expanded={open}
            aria-haspopup="dialog"
            data-active={moreActive || open ? "true" : undefined}
            onClick={() => {
              triggerHaptic("light");
              setOpen((was) => !was);
            }}
          >
            <span className="bottom-tab-ico">
              <Icon name="more" />
            </span>
            <span className="bottom-tab-lbl">{t("mobile.more")}</span>
          </button>
        )}
      </nav>

      {open && overflow.length > 0 && (
        <div
          className="sheet-backdrop no-print"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <section ref={sheetRef} className="bottom-sheet" role="dialog" aria-modal="true" aria-label={t("mobile.moreTitle")}>
            <div className="sheet-handle" aria-hidden="true" />
            <div className="row between sheet-head">
              <h2>{t("mobile.moreTitle")}</h2>
              <button type="button" className="btn quiet small" onClick={() => setOpen(false)}>
                {t("mobile.close")}
              </button>
            </div>
            <div className="sheet-list">
              {overflow.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="sheet-item"
                  aria-current={isNavActive(item.href, current) ? "page" : undefined}
                  onClick={() => {
                    triggerHaptic("light");
                    setOpen(false);
                  }}
                >
                  <Icon name={item.icon} />
                  <span>{t(item.label)}</span>
                </Link>
              ))}
              {adult && (
                <Link
                  href="/account"
                  className="sheet-item"
                  aria-current={current === "/account" ? "page" : undefined}
                  onClick={() => {
                    triggerHaptic("light");
                    setOpen(false);
                  }}
                >
                  <Icon name="user" />
                  <span>{t("nav.account")}</span>
                </Link>
              )}
              {demoOn && (
                <Link
                  href="/demo"
                  className="sheet-item sheet-demo"
                  onClick={() => {
                    triggerHaptic("medium");
                    setOpen(false);
                  }}
                >
                  <Icon name="roles" />
                  <span>{t("mobile.demoSwitch")}</span>
                </Link>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
