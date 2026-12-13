// Thin wrapper over native Android TTS (when running in APK) or the browser's speech synthesis. Nothing is sent to a server.
import type { Lang } from "@/lib/i18n";
import { getNazarNative } from "@/lib/native-bridge";

const TAG: Record<Lang, string> = { ru: "ru-RU", kk: "kk-KZ" };
const NATIVE_TTS_END_EVENT = "nazar:tts-end";

let activeNativeEndListener: (() => void) | null = null;

function clearNativeEndListener() {
  if (activeNativeEndListener && typeof window !== "undefined") {
    window.removeEventListener?.(NATIVE_TTS_END_EVENT, activeNativeEndListener);
  }
  activeNativeEndListener = null;
}

export const speechSupported = () =>
  Boolean(getNazarNative()) || (typeof window !== "undefined" && "speechSynthesis" in window);

export function stopSpeaking() {
  clearNativeEndListener();
  const native = getNazarNative();
  if (native) {
    native.stopSpeak();
    return;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/** Returns "novoice" when the device has no voice for the language, so the caller can tell the reader. */
export function speak(text: string, lang: Lang, onEnd?: () => void): "ok" | "novoice" | "empty" {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "empty";
  const native = getNazarNative();
  if (native) {
    clearNativeEndListener();
    if (onEnd && typeof window !== "undefined" && typeof window.addEventListener === "function") {
      const handler = () => {
        clearNativeEndListener();
        onEnd();
      };
      activeNativeEndListener = handler;
      window.addEventListener(NATIVE_TTS_END_EVENT, handler);
    }
    native.speak(clean, TAG[lang]);
    return "ok";
  }
  const synth = window.speechSynthesis;
  const voices = synth.getVoices();
  if (voices.length && !voices.some((v) => v.lang.toLowerCase().startsWith(lang))) return "novoice";
  synth.cancel();
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = TAG[lang];
  u.rate = 0.95;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  synth.speak(u);
  return "ok";
}
