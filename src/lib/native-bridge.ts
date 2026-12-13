export interface NazarNativeApi {
  speak(text: string, lang: string): void;
  stopSpeak(): void;
  printPage(title: string): void;
}

interface CapacitorPluginSet {
  App?: {
    addListener?(
      eventName: "backButton",
      listenerFunc: (data: { canGoBack?: boolean }) => void,
    ): Promise<{ remove(): Promise<void> }>;
    exitApp?(): Promise<void>;
  };
  Haptics?: {
    impact?(options: { style: "LIGHT" | "MEDIUM" | "HEAVY" }): Promise<void>;
  };
  SplashScreen?: {
    hide?(): Promise<void>;
  };
  StatusBar?: {
    setStyle?(options: { style: "DARK" | "LIGHT" | "DEFAULT" }): Promise<void>;
    setBackgroundColor?(options: { color: string }): Promise<void>;
  };
}

interface CapacitorGlobal {
  isNativePlatform?(): boolean;
  Plugins?: CapacitorPluginSet;
}

type NativeWindow = Window & {
  Capacitor?: CapacitorGlobal;
  NazarNative?: NazarNativeApi;
};

export const CLOSE_SHEET_EVENT = "nazar:close-sheet";

function resolveWindow(win?: Window): NativeWindow | undefined {
  if (win) return win as NativeWindow;
  if (typeof window !== "undefined") return window as NativeWindow;
  return undefined;
}

export function isNativeApp(win?: Window): boolean {
  const w = resolveWindow(win);
  try {
    return Boolean(w?.Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export function getNazarNative(win?: Window): NazarNativeApi | null {
  const w = resolveWindow(win);
  const api = w?.NazarNative;
  if (api && typeof api.speak === "function" && typeof api.stopSpeak === "function" && typeof api.printPage === "function") {
    return api;
  }
  return null;
}

export function getCapacitorPlugins(win?: Window): CapacitorPluginSet | undefined {
  const w = resolveWindow(win);
  return w?.Capacitor?.Plugins;
}

export function triggerHaptic(style: "light" | "medium" = "light"): void {
  if (!isNativeApp()) return;
  try {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const haptics = getCapacitorPlugins()?.Haptics;
    if (haptics?.impact) {
      void haptics.impact({ style: style === "medium" ? "MEDIUM" : "LIGHT" });
      return;
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(style === "medium" ? 14 : 8);
    }
  } catch {
    // Never fail UI actions on haptic errors.
  }
}

export function nativePrint(title: string): boolean {
  const native = getNazarNative();
  if (!native) return false;
  try {
    native.printPage(title || "Nazar");
    return true;
  } catch {
    return false;
  }
}
