import { afterEach, describe, expect, it, vi } from "vitest";
import { getNazarNative, isNativeApp, nativePrint } from "@/lib/native-bridge";
import { speak, speechSupported, stopSpeaking } from "@/components/speech";
import { installState } from "@/components/pwa/install-store";

describe("native bridge & web fallbacks", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports non-native in plain web/node environment", () => {
    expect(isNativeApp()).toBe(false);
    expect(getNazarNative()).toBeNull();
    expect(nativePrint("Report")).toBe(false);
  });

  it("detects Capacitor native platform and hides PWA install prompt", () => {
    vi.stubGlobal("window", {
      Capacitor: { isNativePlatform: () => true },
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal("navigator", { userAgent: "Android", maxTouchPoints: 5 });
    expect(isNativeApp()).toBe(true);
    expect(installState()).toBe("installed");
  });

  it("routes speech.ts and nativePrint through window.NazarNative when present", () => {
    const native = { speak: vi.fn(), stopSpeak: vi.fn(), printPage: vi.fn() };
    vi.stubGlobal("window", { NazarNative: native });

    expect(speechSupported()).toBe(true);
    expect(speak("  Привет   мир ", "ru")).toBe("ok");
    expect(native.speak).toHaveBeenCalledWith("Привет мир", "ru-RU");

    stopSpeaking();
    expect(native.stopSpeak).toHaveBeenCalledTimes(1);

    expect(nativePrint("Сводка")).toBe(true);
    expect(native.printPage).toHaveBeenCalledWith("Сводка");
  });

  it("returns empty for blank speech text even with NazarNative", () => {
    const native = { speak: vi.fn(), stopSpeak: vi.fn(), printPage: vi.fn() };
    vi.stubGlobal("window", { NazarNative: native });
    expect(speak("   ", "kk")).toBe("empty");
    expect(native.speak).not.toHaveBeenCalled();
  });

  it("invokes onEnd when native Android TTS dispatches nazar:tts-end and cleans up on stopSpeaking", () => {
    const listeners = new Map<string, Set<() => void>>();
    const native = { speak: vi.fn(), stopSpeak: vi.fn(), printPage: vi.fn() };
    vi.stubGlobal("window", {
      NazarNative: native,
      addEventListener: (ev: string, fn: () => void) => {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev)!.add(fn);
      },
      removeEventListener: (ev: string, fn: () => void) => {
        listeners.get(ev)?.delete(fn);
      },
    });

    const onEnd = vi.fn();
    expect(speak("Сәлем", "kk", onEnd)).toBe("ok");
    listeners.get("nazar:tts-end")?.forEach((fn) => fn());
    expect(onEnd).toHaveBeenCalledTimes(1);

    const onEndCancelled = vi.fn();
    speak("Екінші", "kk", onEndCancelled);
    stopSpeaking();
    listeners.get("nazar:tts-end")?.forEach((fn) => fn());
    expect(onEndCancelled).not.toHaveBeenCalled();
  });
});
