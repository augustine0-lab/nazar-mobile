# Nazar Mobile App & Google Cloud / Firebase Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the Nazar Next.js + SQLite platform into a full-featured mobile-first Android application (`.apk`) backed by Google Cloud Run and distributed via a Firebase Hosting portal, preserving 100% of Nazar's ~35 screens, 5 roles, RU/KK languages, camera/mic features, and demo mode.

**Architecture:** The Next.js UI gets a responsive mobile-first shell (fixed 5-slot Bottom Tab Bar per role, Bottom Sheet "Ещё", compact single-row App Bar, quick Demo role switcher) plus a typed native runtime bridge (`window.NazarNative` + Capacitor plugins). A Capacitor Android project wraps the live HTTPS Google Cloud Run deployment with native Android `TextToSpeech`, `PrintManager`, `DownloadListener`, camera/microphone WebView permissions, StatusBar/SplashScreen/Back-button/Haptics handling, and a local offline/cold-start shell. Firebase Hosting in the same project serves a bilingual portal with a direct download of the compiled APK and a link to the live Cloud Run app.

**Tech Stack:** Next.js 15, React 19, TypeScript, Vitest, Playwright, Capacitor 7 (Android), Android SDK 34–36 + Gradle (Android Studio JBR), Docker, Google Cloud Run, Firebase Hosting.

**Spec:** `docs/superpowers/specs/2026-11-29-nazar-mobile-app-design.md`

## Global Constraints

- Android package ID: `kz.nazar.app`, app name: `Nazar`.
- Languages: every new UI string must be added in both Russian (`ru`) and Kazakh (`kk`) and pass `tests/unit/i18n.test.ts` (real Kazakh translations, matching placeholders).
- Privacy: children's data pages must never be cached offline (`public/sw.js` privacy guarantee remains intact).
- Desktop layout (`≥ 769px`) must remain intact and usable alongside the new mobile layout (`≤ 768px` and `html[data-native="1"]`).
- Cloud Run deployment connects directly to the APK (`https://nazar-...run.app`) so all 4 cookies (`nazar_sid`, `nazar_lang`, `nazar_prefs`, `nazar_flash`) and SSE `/api/room/events` work without Firebase Hosting proxy limits; Firebase Hosting serves only the static portal and `nazar.apk`.
- Production cookies remain `secure: true` by default; HTTP cookies are allowed only when `INSECURE_LOCAL_COOKIES=on` is explicitly set for local emulator testing.
- Workspace is not initialized as a git repo (unpacked archive); skip `git commit` steps unless git is initialized, and verify via `npm run typecheck`, `npm test`, `npm run build`, Playwright, and Gradle.

## Review Focus

- **Cold start timeout on Cloud Run (`--min-instances 0`):** First open after idle can take 10–20s while SQLite migrates and seeds; `mobile-shell/offline.html` must distinguish cold-start/retry cleanly and not trap the user without a working "Повторить / Қайталау" reload to the live server URL. (Pinned in Task 4.)
- **Active tab highlight for nested & overflow routes:** Visiting `/parent/plan` or `/teacher/student/[id]` must highlight either its parent primary tab or the "Ещё" button — never leaving the Bottom Tab Bar with zero active indicators or crashing on dynamic segments. (Pinned in Task 1 & Task 3.)
- **Android Hardware Back button with open Bottom Sheet vs root screens:** Pressing Back while the "Ещё" Bottom Sheet is open must close the sheet instead of navigating away; pressing Back on a role's root page (`/student`, `/teacher`, `/parent`, `/psych`, `/admin`, `/login`) must require a second tap within 2 seconds instead of immediately killing the app. (Pinned in Task 2.)
- **PWA install banner inside native APK:** Inside Capacitor (`isNativeApp() === true`), `InstallButton` and `InstallCard` must never prompt the user to "install Nazar as a PWA". (Pinned in Task 2.)
- **Kazakh/Russian TTS & Print fallback when `NazarNative` is absent (desktop/mobile web):** `speech.ts` and `PrintButton.tsx` must work identically in standard browsers when `window.NazarNative` is undefined, and delegate cleanly when `window.NazarNative` is present. (Pinned in Task 2.)

---

### Task 1: Mobile Navigation Model, Icons, i18n Keys & Local Cookie Flag

**Files:**
- Create: `src/lib/mobile-nav.ts`
- Modify: `src/lib/i18n/messages/pwa.ts`
- Modify: `src/components/ui/Icon.tsx`
- Modify: `src/lib/session.ts`
- Test: `tests/unit/mobile-nav.test.ts`

**Interfaces:**
- Consumes: `Role` from `@/db/schema`, `MsgKey` from `@/lib/i18n`, `IconName` from `@/components/ui/Icon`.
- Produces:
  - `export type NavItem = { href: string; label: MsgKey; icon: IconName };`
  - `export type RoleMobileNav = { primary: NavItem[]; overflow: NavItem[] };`
  - `export function getRoleNav(role: Role): NavItem[]` (full desktop nav list)
  - `export function getMobileNav(role: Role): RoleMobileNav` (`primary.length <= 5`, and when `overflow.length > 0`, `primary.length === 4` so the 5th slot is "Ещё")
  - `export function isNavActive(href: string, current: string): boolean`
  - `export function isOverflowActive(role: Role, current: string): boolean`
  - `export function isRootRoute(pathname: string): boolean`
  - Icons `more` (`Ellipsis`) and `roles` (`Repeat2`) in `Icon.tsx`.

- [ ] **Step 1: Write failing unit tests in `tests/unit/mobile-nav.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { getMobileNav, isNavActive, isOverflowActive, isRootRoute } from "@/lib/mobile-nav";
import type { Role } from "@/db/schema";

const ROLES: Role[] = ["STUDENT", "TEACHER", "PARENT", "PSYCHOLOGIST", "ADMIN"];

describe("mobile navigation split", () => {
  it("never exceeds 5 bottom bar slots for any role (including More button)", () => {
    for (const role of ROLES) {
      const { primary, overflow } = getMobileNav(role);
      const slots = primary.length + (overflow.length > 0 ? 1 : 0);
      expect(slots, role).toBeLessThanOrEqual(5);
      expect(primary.length, role).toBeGreaterThanOrEqual(2);
    }
  });

  it("matches exact role tabs from spec for TEACHER and PARENT overflow", () => {
    const teacher = getMobileNav("TEACHER");
    expect(teacher.primary.map((i) => i.href)).toEqual(["/teacher", "/teacher/week", "/chat", "/room"]);
    expect(teacher.overflow.map((i) => i.href)).toEqual(["/teacher/class", "/techniques", "/help"]);

    const parent = getMobileNav("PARENT");
    expect(parent.primary.map((i) => i.href)).toEqual(["/parent", "/parent/week", "/parent/homework", "/chat"]);
    expect(parent.overflow.map((i) => i.href)).toEqual(["/parent/schedule", "/parent/rewards", "/parent/plan", "/help"]);

    expect(getMobileNav("STUDENT").overflow).toEqual([]);
    expect(getMobileNav("PSYCHOLOGIST").overflow).toEqual([]);
    expect(getMobileNav("ADMIN").overflow).toEqual([]);
  });

  it("detects active nested routes and overflow routes", () => {
    expect(isNavActive("/teacher", "/teacher/student/123")).toBe(true);
    expect(isNavActive("/teacher", "/teacher/week")).toBe(false);
    expect(isNavActive("/chat", "/chat/abc")).toBe(true);
    expect(isOverflowActive("PARENT", "/parent/plan")).toBe(true);
    expect(isOverflowActive("PARENT", "/parent/health")).toBe(true);
    expect(isOverflowActive("PARENT", "/account")).toBe(true);
    expect(isOverflowActive("PARENT", "/parent")).toBe(false);
    expect(isOverflowActive("TEACHER", "/techniques")).toBe(true);
    expect(isOverflowActive("STUDENT", "/student")).toBe(false);
  });

  it("identifies root routes for Android back-button double-tap exit", () => {
    expect(isRootRoute("/student")).toBe(true);
    expect(isRootRoute("/teacher")).toBe(true);
    expect(isRootRoute("/parent")).toBe(true);
    expect(isRootRoute("/psych")).toBe(true);
    expect(isRootRoute("/admin")).toBe(true);
    expect(isRootRoute("/login")).toBe(true);
    expect(isRootRoute("/teacher/student/123")).toBe(false);
    expect(isRootRoute("/parent/week")).toBe(false);
  });
});
```

- [ ] **Step 2: Run unit test to verify it fails**

Run: `npx vitest run tests/unit/mobile-nav.test.ts`
Expected: FAIL (`Cannot find module '@/lib/mobile-nav'`).

- [ ] **Step 3: Add `more` and `roles` icons in `src/components/ui/Icon.tsx`**

Import `Ellipsis` and `Repeat2` from `lucide-react` and add `more: Ellipsis, roles: Repeat2` to `ICONS`.

- [ ] **Step 4: Add RU/KK mobile i18n keys in `src/lib/i18n/messages/pwa.ts`**

Add entries (real Russian and Kazakh translations):
- `"mobile.more": ["Ещё", "Тағы"]`
- `"mobile.moreTitle": ["Другие разделы", "Басқа бөлімдер"]`
- `"mobile.roles": ["Роли", "Рөлдер"]`
- `"mobile.close": ["Закрыть", "Жабу"]`
- `"mobile.backExit": ["Нажмите «Назад» ещё раз для выхода", "Шығу үшін «Артқа» түймесін тағы басыңыз"]`
- `"mobile.demoSwitch": ["Сменить роль (демо)", "Рөлді ауыстыру (демо)"]`

- [ ] **Step 5: Implement `src/lib/mobile-nav.ts`**

Implement `getRoleNav`, `getMobileNav`, `isNavActive`, `isOverflowActive`, `isRootRoute` matching the exact tab order in Section 4.2 of the spec. Note for `isNavActive(href, current)`: exact match OR nested subpath match when `href` is not a parent of another sibling nav item (e.g. `/teacher` matches `/teacher/student/...`, `/teacher/seat/...`, `/teacher/board`, `/teacher/read/...` while NOT matching `/teacher/week` or `/teacher/class`; `/parent/health` and `/account` highlight overflow for `PARENT`/`TEACHER`).

- [ ] **Step 6: Add `INSECURE_LOCAL_COOKIES` opt-in in `src/lib/session.ts`**

Change `secure: process.env.NODE_ENV === "production"` to `secure: process.env.NODE_ENV === "production" && process.env.INSECURE_LOCAL_COOKIES !== "on"`.

- [ ] **Step 7: Run tests and typecheck**

Run: `npx vitest run tests/unit/mobile-nav.test.ts tests/unit/i18n.test.ts && npm run typecheck`
Expected: All tests PASS and 0 TypeScript errors.

---

### Task 2: Native Runtime Bridge (`native-bridge.ts`, `CapacitorBridge.tsx`), Speech, Print & PWA Integration

**Files:**
- Create: `src/lib/native-bridge.ts`
- Create: `src/components/mobile/CapacitorBridge.tsx`
- Modify: `src/components/speech.ts`
- Modify: `src/components/PrintButton.tsx`
- Modify: `src/components/pwa/install-store.ts`
- Modify: `src/app/layout.tsx`
- Test: `tests/unit/native-bridge.test.ts`

**Interfaces:**
- Consumes: `isRootRoute` from `@/lib/mobile-nav`, `Lang` from `@/lib/i18n`, `useI18n` from `@/lib/i18n/client`.
- Produces:
  - `export interface NazarNativeApi { speak(text: string, lang: string): void; stopSpeak(): void; printPage(title: string): void; }`
  - `export const CLOSE_SHEET_EVENT = "nazar:close-sheet";`
  - `export function isNativeApp(win?: Window): boolean`
  - `export function getNazarNative(win?: Window): NazarNativeApi | null`
  - `export function triggerHaptic(style?: "light" | "medium"): void`
  - `export function nativePrint(title: string): boolean` (returns `true` if handled natively, `false` to fall back to `window.print()`)
  - `<CapacitorBridge />` React client component mounted in `src/app/layout.tsx`.

- [ ] **Step 1: Write failing unit tests in `tests/unit/native-bridge.test.ts`**

```ts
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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/native-bridge.test.ts`
Expected: FAIL (`Cannot find module '@/lib/native-bridge'`).

- [ ] **Step 3: Implement `src/lib/native-bridge.ts`**

Implement `isNativeApp`, `getNazarNative`, `nativePrint`, `CLOSE_SHEET_EVENT`, and `triggerHaptic` (calling `window.Capacitor?.Plugins?.Haptics?.impact(...)` safely inside try/catch, or `navigator.vibrate(10)` fallback only when native and reduced-motion is off). Use zero hard static imports of `@capacitor/*` inside Next.js bundles so web builds stay fast and clean; use `window.Capacitor?.Plugins` directly (Capacitor injects plugin proxies onto `window.Capacitor.Plugins` on native Android).

- [ ] **Step 4: Update `src/components/speech.ts`, `src/components/PrintButton.tsx`, and `src/components/pwa/install-store.ts`**

- In `speech.ts`: check `getNazarNative()` first in `speechSupported()`, `stopSpeaking()`, and `speak()` (passing `TAG[lang]` = `"ru-RU"` or `"kk-KZ"`).
- In `PrintButton.tsx`: in `onClick`, call `if (!nativePrint(document.title)) window.print()`.
- In `install-store.ts`: in `isStandalone()`, return `true` if `isNativeApp()` is true.

- [ ] **Step 5: Implement `src/components/mobile/CapacitorBridge.tsx` and wire into `src/app/layout.tsx`**

In `CapacitorBridge.tsx`:
- On mount, if `!isNativeApp()`, return `null` immediately.
- Set `document.documentElement.dataset.native = "1"`.
- Hide `window.Capacitor?.Plugins?.SplashScreen?.hide?.()` safely.
- Sync `StatusBar` (`setStyle` / `setBackgroundColor`) with light/dark theme via `MutationObserver` on `document.documentElement` (`data-theme`) and `prefers-color-scheme` media listener.
- Register `window.Capacitor?.Plugins?.App?.addListener("backButton", ...)`:
  1. Dispatch cancelable `new CustomEvent(CLOSE_SHEET_EVENT, { cancelable: true })`; if `defaultPrevented`, stop (sheet closed).
  2. If `!isRootRoute(window.location.pathname)` and `window.history.length > 1`, call `window.history.back()`.
  3. Otherwise, require double-tap within 2000ms: first tap shows a small bottom toast with `t("mobile.backExit")`; second tap calls `window.Capacitor?.Plugins?.App?.exitApp?.()`.
- Mount `<CapacitorBridge />` next to `<Pwa />` in `src/app/layout.tsx`.

- [ ] **Step 6: Run tests and typecheck**

Run: `npx vitest run tests/unit/native-bridge.test.ts && npm run typecheck`
Expected: PASS and 0 TypeScript errors.

---

### Task 3: Mobile-First UI Shell (`BottomNav.tsx`, Compact App Bar, Mobile Login & CSS)

**Files:**
- Create: `src/components/mobile/BottomNav.tsx`
- Modify: `src/components/Shell.tsx`
- Modify: `src/app/login/page.tsx`
- Modify: `src/app/design.css`
- Modify: `src/app/globals.css`
- Modify: `tests/e2e/pwa.spec.ts`

**Interfaces:**
- Consumes: `getRoleNav`, `getMobileNav`, `isNavActive`, `isOverflowActive` from `@/lib/mobile-nav`; `CLOSE_SHEET_EVENT`, `triggerHaptic` from `@/lib/native-bridge`; `Icon` from `@/components/ui/Icon`; `useI18n` from `@/lib/i18n/client`.
- Produces:
  - `<BottomNav role={user.role} current={current} unreadChat={unreadChat} demoOn={demoOn} adult={adult} />` rendered by `Shell.tsx`.
  - Mobile CSS classes: `.bottom-nav`, `.bottom-tab`, `.sheet-backdrop`, `.bottom-sheet`, `.sheet-item`, `.demo-switch-btn`, `.login-mobile-banner`.

- [ ] **Step 1: Implement `src/components/mobile/BottomNav.tsx`**

Client component:
- Calls `getMobileNav(role)` to get `primary` (up to 5 items) and `overflow` (for `TEACHER` and `PARENT`).
- Renders `<nav className="bottom-nav" aria-label={t("nav.sections")}>` with `<Link>` items for `primary`, showing `<Icon name={item.icon} />`, short label `<span>{t(item.label)}</span>`, `aria-current={isNavActive(item.href, current) ? "page" : undefined}`, unread badge when `item.href === "/chat" && unreadChat > 0`, and `onClick={() => triggerHaptic("light")}`.
- When `overflow.length > 0`, renders a 5th `<button type="button" className="bottom-tab" aria-expanded={open} aria-haspopup="dialog" data-active={isOverflowActive(role, current) ? "true" : undefined}>` with `<Icon name="more" />` and `t("mobile.more")`.
- When `open` is true, renders backdrop `.sheet-backdrop` + dialog `.bottom-sheet` containing:
  - Header with `t("mobile.moreTitle")` and close button (`t("mobile.close")`).
  - Links for all `overflow` items + `/account` (when `adult`) + `/demo` (`t("mobile.demoSwitch")`, when `demoOn`).
- Listens for `Escape` key and `window` event `CLOSE_SHEET_EVENT` (calling `e.preventDefault()` and closing the sheet when open).

- [ ] **Step 2: Update `src/components/Shell.tsx` and `src/app/login/page.tsx`**

- In `Shell.tsx`:
  - Replace hardcoded `NAV` / `NAV_ICON` with `getRoleNav(user.role)` from `@/lib/mobile-nav`.
  - Check `const demoOn = demoEnabled();`.
  - Add compact quick role-switcher `<Link href="/demo" className="btn quiet demo-switch-btn" title={t("mobile.demoSwitch")} aria-label={t("mobile.demoSwitch")}><Icon name="roles" /></Link>` inside `.who` when `demoOn` is true.
  - Render `<BottomNav role={user.role} current={current} unreadChat={unreadChat} demoOn={demoOn} adult={adult} />` after `<main className="page">`.
- In `src/app/login/page.tsx`:
  - Add a compact `.login-mobile-banner` inside `.login-card` (hidden on desktop `> 860px`, visible on mobile) with the gradient accent badge, Nazar tagline, and prominent one-tap "Режим показа" button at the top when `demoEnabled()` is true.

- [ ] **Step 3: Style mobile Bottom Tab Bar, Bottom Sheet, compact Top Bar & responsive tables in `src/app/design.css` and `src/app/globals.css`**

- Hide `.bottom-nav` on desktop (`min-width: 769px` when not `html[data-native="1"]`).
- On `@media (max-width: 768px)` and `html[data-native="1"]`:
  - Hide `.topnav` (replaced by `.bottom-nav`).
  - Keep `.topbar-inner` strictly single-row (`grid-template-columns: auto minmax(0, 1fr)`, compact padding with `env(safe-area-inset-top)`).
  - Show `.bottom-nav` fixed at bottom (`position: fixed; inset: auto 0 0; z-index: 45; padding-bottom: max(8px, env(safe-area-inset-bottom))`) with glassmorphism in normal mode and flat `--surface` in `html[data-calm="1"]`.
  - Add `.page { padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px)); }` and raise `.toast` / `.net-note` above `.bottom-nav`.
  - Hide `.install-btn, .install-card` under `html[data-native="1"]` and disable tap highlight / button text selection.
  - Style `.sheet-backdrop` and `.bottom-sheet` with rounded top corners (`24px 24px 0 0`), slide-up animation (disabled under `prefers-reduced-motion` and `data-calm="1"`), large 48px touch rows.
  - Ensure `table.data` and wide grids never widen the page beyond `100%` viewport on 360px screens.

- [ ] **Step 4: Update `tests/e2e/pwa.spec.ts` for mobile Bottom Tab Bar and overflow sheet**

Update the `"on a phone"` test block (360×740):
- Keep the `scroll <= width` and single-row `.who` checks across all roles and pages.
- Replace `.topnav [aria-current="page"]` check with verifying `.bottom-nav` is visible and either `.bottom-nav [aria-current="page"]` or `.bottom-nav [data-active="true"]` is in viewport.
- Add a test verifying that for `gulnar` (parent) and `aigul` (teacher) at 360×740, tapping the "Ещё" button opens `.bottom-sheet` and navigating to `/parent/plan` highlights "Ещё" as active.

- [ ] **Step 5: Run full verification suite for web & mobile UI**

Run: `npm run typecheck && npm test && npm run build`
Expected: 0 TS errors, all unit tests pass, Next.js production build succeeds.
Then run Playwright phone E2E test: `npx playwright test tests/e2e/pwa.spec.ts`
Expected: PASS.

---

### Task 4: Capacitor Android Project, `NazarNative` Java Bridges, Assets & Verification APK

**Files:**
- Create: `capacitor.config.ts`
- Create: `mobile-shell/index.html`
- Create: `mobile-shell/offline.html`
- Create: `scripts/mobile-assets.mjs`
- Create: `android/` (generated via `npx cap add android`)
- Modify: `android/app/src/main/AndroidManifest.xml`
- Modify: `android/app/src/main/java/kz/nazar/app/MainActivity.java`
- Modify: `android/app/build.gradle` (if needed for Java/SDK compatibility)
- Modify: `package.json` (add Capacitor deps + `mobile:*` scripts)

**Interfaces:**
- Consumes: `window.NazarNative` contract from Task 2 (`speak(text, lang)`, `stopSpeak()`, `printPage(title)`), `public/icons/icon-512.png`, `public/icons/maskable-512.png`.
- Produces:
  - Buildable Android project at `android/` producing `android/app/build/outputs/apk/debug/app-debug.apk`.
  - `npm run mobile:assets`, `npm run mobile:sync`, `npm run mobile:apk`, `npm run mobile:open`.
  - `CAPACITOR_SERVER_URL` env variable support in `capacitor.config.ts`.

- [ ] **Step 1: Install Capacitor dependencies**

Run: `npm install @capacitor/core @capacitor/android @capacitor/app @capacitor/haptics @capacitor/splash-screen @capacitor/status-bar && npm install -D @capacitor/cli`
Expected: Clean install, `npx cap --version` prints installed version.

- [ ] **Step 2: Create `mobile-shell/index.html` and `mobile-shell/offline.html`**

- `mobile-shell/index.html`: branded Nazar startup screen (inline SVG eye mark, soft gradient background, RU/KK loading text).
- `mobile-shell/offline.html`: bilingual RU/KK offline & Cloud Run cold-start retry screen (explains no child data is stored offline, shows a prominent "Повторить / Қайталау" button that reloads the configured server URL or `location.reload()`, plus a spinner notice if the cloud server is waking up).

- [ ] **Step 3: Create `capacitor.config.ts`**

Configure:
- `appId: "kz.nazar.app"`, `appName: "Nazar"`, `webDir: "mobile-shell"`.
- Read `const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();`
- When `serverUrl` is set, set `server: { url: serverUrl, cleartext: serverUrl.startsWith("http://"), allowNavigation: ["*.run.app", "*.web.app", "*.firebaseapp.com"], errorPath: "offline.html" }`.
- Configure `plugins.SplashScreen` (`launchShowDuration: 1800`, `launchAutoHide: true`, `backgroundColor: "#5a4fd8"`, `showSpinner: false`) and `plugins.StatusBar` (`overlaysWebView: false`, `backgroundColor: "#f6f5fb"`).

- [ ] **Step 4: Generate Android project and icon/splash assets**

- Create `scripts/mobile-assets.mjs` (using pure Node or sharp/canvas/existing PNGs from `public/icons/`) to copy/populate `android/app/src/main/res/mipmap-*` launcher icons (`ic_launcher.png`, `ic_launcher_round.png`, `ic_launcher_foreground.png`) and splash drawable (`drawable/splash.png`, `values/colors.xml` with `#5a4fd8`).
- Run `npx cap add android` and `node scripts/mobile-assets.mjs`.

- [ ] **Step 5: Configure `AndroidManifest.xml` permissions and implement `MainActivity.java`**

- In `AndroidManifest.xml`, add permissions: `INTERNET`, `ACCESS_NETWORK_STATE`, `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `VIBRATE`, and `<uses-feature android:name="android.hardware.camera" android:required="false" />`.
- In `android/app/src/main/java/kz/nazar/app/MainActivity.java`:
  1. Initialize Android `TextToSpeech` in `onCreate` and shut it down in `onDestroy`.
  2. Register `@JavascriptInterface` object `"NazarNative"` on the Capacitor WebView:
     - `speak(String text, String langTag)`: sets locale (`Locale.forLanguageTag(langTag)`), falls back to Russian/default if locale unavailable, calls `tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "nazar-tts")`.
     - `stopSpeak()`: calls `tts.stop()`.
     - `printPage(String title)`: posts to UI thread and calls `PrintManager.print(safeTitle, webView.createPrintDocumentAdapter(safeTitle), new PrintAttributes.Builder().build())`.
  3. Wrap/extend WebView `WebChromeClient` (delegating all other methods to Capacitor's existing `WebChromeClient`) so `onPermissionRequest(PermissionRequest request)`:
     - Checks origin is trusted (`https://` or `localhost`/`10.0.2.2`).
     - Requests Android runtime `CAMERA` / `RECORD_AUDIO` permissions via `ActivityCompat.requestPermissions` if not yet granted, holds the pending `PermissionRequest`, and calls `request.grant(request.getResources())` once granted (or `request.deny()` if denied).
  4. Attach `WebView.setDownloadListener(...)` to download JSON exports (`/api/export/...`) using the WebView's cookies (`CookieManager.getInstance().getCookie(url)`) via Android `DownloadManager` into `Environment.DIRECTORY_DOWNLOADS` and display a short `Toast`.

- [ ] **Step 6: Add `mobile:*` npm scripts in `package.json` and compile verification APK**

Add to `package.json` scripts:
- `"mobile:assets": "node scripts/mobile-assets.mjs"`
- `"mobile:sync": "npx cap sync android && npm run mobile:assets"`
- `"mobile:apk": "node scripts/build-apk.mjs"` (a small Node helper that sets `JAVA_HOME` to Android Studio JBR if unset, `ANDROID_HOME` to `%LOCALAPPDATA%\Android\Sdk` if unset, runs `gradlew.bat assembleDebug`, and prints the output APK path)
- `"mobile:open": "npx cap open android"`

Run: `npm run mobile:sync && npm run mobile:apk`
Expected: Gradle `BUILD SUCCESSFUL` and `android/app/build/outputs/apk/debug/app-debug.apk` exists (non-empty).

---

### Task 5: Google Cloud Run & Firebase Hosting Config, Bilingual APK Portal & Deploy Scripts

**Files:**
- Modify: `Dockerfile` (verify Cloud Run `PORT=8080` compatibility & non-root `/app/data`)
- Create: `firebase.json`
- Create: `firebase-public/index.html`
- Create: `scripts/deploy-gcp.ps1`
- Create: `docs/MOBILE_DEPLOY.md`

**Interfaces:**
- Consumes: `android/app/build/outputs/apk/debug/app-debug.apk` from Task 4, `public/icons/icon-192.png`.
- Produces:
  - Ready `firebase.json` configuring Firebase Hosting (`"public": "firebase-public"`, APK `Content-Type: application/vnd.android.package-archive` and `Content-Disposition: attachment` header for `/nazar.apk`).
  - Bilingual RU/KK portal `firebase-public/index.html` with `__CLOUD_RUN_URL__` placeholder replaced during deploy, APK download button (`/nazar.apk`), web launch button, and 5-role demo guide.
  - One-command deploy script `scripts/deploy-gcp.ps1 -ProjectId <id> [-Region europe-west1] [-GeminiApiKey <key>]`.

- [ ] **Step 1: Verify `Dockerfile` for Cloud Run**

Ensure `Dockerfile` respects Cloud Run's injected `PORT` (default `8080` or `3000`), sets `HOSTNAME=0.0.0.0`, creates `/app/data` owned by `node`, and runs `npx tsx src/db/init.ts && npx next start -p ${PORT:-8080} -H 0.0.0.0`. Keep `HEALTHCHECK` using `${PORT:-8080}`.

- [ ] **Step 2: Create `firebase.json` and `firebase-public/index.html`**

- `firebase.json`:
  - `hosting.public`: `"firebase-public"`
  - `headers` for `/nazar.apk` setting `Content-Type: application/vnd.android.package-archive`, `Content-Disposition: attachment; filename="Nazar.apk"`, `Cache-Control: no-cache`.
- `firebase-public/index.html` (plus copy `public/icons/icon-192.png` to `firebase-public/icon-192.png`):
  - Clean, self-contained HTML+CSS+JS matching Nazar's «Мягкий градиент» design with RU/KK toggle, primary button «Скачать Android-приложение (APK)», secondary button «Открыть веб-версию», QR-friendly layout, and quick demo credentials card for the professor.

- [ ] **Step 3: Create `scripts/deploy-gcp.ps1` and `docs/MOBILE_DEPLOY.md`**

- `scripts/deploy-gcp.ps1`:
  1. Deploys Docker container to Google Cloud Run (`--region $Region --memory 1Gi --cpu 1 --max-instances 1 --min-instances 0 --allow-unauthenticated --set-env-vars DEMO_SEED=on,DEMO_MODE=on`).
  2. Fetches live `CLOUD_RUN_URL` and checks `GET $CLOUD_RUN_URL/api/health`.
  3. Runs `CAPACITOR_SERVER_URL=$CLOUD_RUN_URL npm run mobile:sync` and `npm run mobile:apk`.
  4. Copies `android/app/build/outputs/apk/debug/app-debug.apk` to `firebase-public/nazar.apk`, injects `$CLOUD_RUN_URL` into `firebase-public/index.html`, and deploys Firebase Hosting (`npx firebase-tools deploy --only hosting --project $ProjectId`).
  5. Prints both final HTTPS URLs (Firebase Hosting portal + Cloud Run app) and local APK path.
- `docs/MOBILE_DEPLOY.md`: concise step-by-step Russian guide for presenting, re-deploying, and installing on an Android phone or emulator.

- [ ] **Step 4: Validate JSON/HTML/Docker syntax**

Run: `node -e "JSON.parse(require('fs').readFileSync('firebase.json','utf8')); console.log('firebase.json OK')" && npm run typecheck && npm test`
Expected: `firebase.json OK`, 0 TS errors, all unit tests pass.

---

### Task 6: Live Google Cloud Run + Firebase Hosting Deployment, Final APK & Verification

**Files:**
- Create/Update: `.firebaserc` (bound to user's chosen Firebase/GCP project)
- Update: `firebase-public/index.html` (with live Cloud Run URL)
- Update: `firebase-public/nazar.apk` (final APK pointing to live Cloud Run URL)

- [ ] **Step 1: Check Firebase / Google Cloud authentication & select project**

Check Firebase login and project list via `firebase-mcp-server` (`firebase_get_environment` / `firebase_list_projects`) or `npx firebase-tools@latest login` / `gcloud` (asking user to sign in / confirm project ID if needed).

- [ ] **Step 2: Deploy Nazar container to Google Cloud Run**

Deploy to user's Blaze project (`europe-west1`, `1Gi`, `max-instances=1`, `min-instances=0`, `DEMO_SEED=on`, `DEMO_MODE=on`, optional `GEMINI_API_KEY`).
Verify `curl -f https://<cloud-run-url>/api/health` returns `200 OK` and `/demo` loads cleanly.

- [ ] **Step 3: Build final production-connected Android APK**

Run with live `CAPACITOR_SERVER_URL=https://<cloud-run-url>`:
`npm run mobile:sync && npm run mobile:apk`
Verify `android/app/src/main/assets/capacitor.config.json` contains the live `https://...run.app` URL and `android/app/build/outputs/apk/debug/app-debug.apk` is built freshly.

- [ ] **Step 4: Deploy Firebase Hosting portal + `nazar.apk`**

Copy `app-debug.apk` to `firebase-public/nazar.apk`, stamp live Cloud Run URL into `firebase-public/index.html`, run Firebase Hosting deploy, and verify:
- `https://<project-id>.web.app` returns `200 OK`
- `https://<project-id>.web.app/nazar.apk` returns `200 OK` with Android APK headers.

- [ ] **Step 5: Final verification pass**

Run `npm run typecheck && npm test && npm run build` and verify live Cloud Run + Firebase Hosting URLs and final APK output path. Present both URLs and the APK path clearly to the user.
