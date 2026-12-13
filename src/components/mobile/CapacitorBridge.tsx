"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { isRootRoute } from "@/lib/mobile-nav";
import { CLOSE_SHEET_EVENT, getCapacitorPlugins, isNativeApp } from "@/lib/native-bridge";

function isDarkTheme(): boolean {
  const explicit = document.documentElement.getAttribute("data-theme");
  if (explicit === "dark") return true;
  if (explicit === "light") return false;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

/**
 * Integrates Nazar with the Android Capacitor runtime when running inside the APK:
 * marks html[data-native="1"], syncs the Android status bar with light/dark mode,
 * hides the splash screen once hydrated, and handles the Android hardware Back button.
 */
export function CapacitorBridge() {
  const { t } = useI18n();
  const [backHint, setBackHint] = useState(false);
  const lastBackRef = useRef(0);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!isNativeApp()) return;
    document.documentElement.dataset.native = "1";

    const plugins = getCapacitorPlugins();
    void plugins?.SplashScreen?.hide?.().catch(() => undefined);

    const syncStatusBar = () => {
      const dark = isDarkTheme();
      // StatusBar style: "DARK" = light icons on dark bar; "LIGHT" = dark icons on light bar.
      void plugins?.StatusBar?.setStyle?.({ style: dark ? "DARK" : "LIGHT" }).catch(() => undefined);
      void plugins?.StatusBar?.setBackgroundColor?.({ color: dark ? "#121120" : "#f6f5fb" }).catch(() => undefined);
    };
    syncStatusBar();

    const observer = new MutationObserver(syncStatusBar);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener?.("change", syncStatusBar);

    let listenerHandle: { remove(): Promise<void> } | undefined;
    const attachBack = async () => {
      if (!plugins?.App?.addListener) return;
      listenerHandle = await plugins.App.addListener("backButton", () => {
        const closeEvent = new CustomEvent(CLOSE_SHEET_EVENT, { cancelable: true });
        window.dispatchEvent(closeEvent);
        if (closeEvent.defaultPrevented) return;

        const path = window.location.pathname;
        if (!isRootRoute(path) && window.history.length > 1) {
          window.history.back();
          return;
        }

        const now = Date.now();
        if (now - lastBackRef.current < 2000) {
          void plugins.App?.exitApp?.();
          return;
        }
        lastBackRef.current = now;
        setBackHint(true);
        clearTimeout(hintTimerRef.current);
        hintTimerRef.current = setTimeout(() => setBackHint(false), 2000);
      });
    };
    void attachBack().catch(() => undefined);

    return () => {
      observer.disconnect();
      mq?.removeEventListener?.("change", syncStatusBar);
      clearTimeout(hintTimerRef.current);
      void listenerHandle?.remove().catch(() => undefined);
    };
  }, []);

  if (!backHint) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      {t("mobile.backExit")}
    </div>
  );
}
