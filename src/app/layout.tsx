import type { Metadata, Viewport } from "next";
// Fonts are served from our own server: children's browsers make no requests to third parties.
import "@fontsource/golos-text/400.css";
import "@fontsource/golos-text/500.css";
import "@fontsource/golos-text/600.css";
import "@fontsource/golos-text/700.css";
import "@fontsource/unbounded/500.css";
import "@fontsource/unbounded/700.css";
import "./globals.css";
import "./design.css";
import "./show.css";
import { I18nProvider } from "@/lib/i18n/client";
import { dictionary } from "@/lib/i18n";
import { getLang, getT } from "@/lib/i18n/server";
import { getPrefs } from "@/lib/prefs-server";
import { prefsAttributes } from "@/lib/prefs";
import { Pwa } from "@/components/pwa/Pwa";
import { CapacitorBridge } from "@/components/mobile/CapacitorBridge";
import { FrameAgent } from "@/components/show/FrameAgent";
import { demoEnabled } from "@/lib/demo-mode";
import { frameView } from "@/lib/session";
import { frameScript, reopenScript } from "@/lib/show/view";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
    title: t("app.name"),
    description: t("app.description"),
    applicationName: "Nazar",
    // Installed on an iPhone, Nazar opens full screen with its own name and icon under it.
    appleWebApp: { capable: true, title: "Nazar", statusBarStyle: "default" },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f5fb" },
    { media: "(prefers-color-scheme: dark)", color: "#121120" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const prefs = await getPrefs();
  // Set only for a screen of the show's stage: then every request of this page is made by that person.
  const view = await frameView();
  return (
    <html lang={lang} {...prefsAttributes(prefs)} data-frame={view ? "" : undefined}>
      <body>
        {(view || demoEnabled()) && <script dangerouslySetInnerHTML={{ __html: view ? frameScript(view) : reopenScript }} />}
        <I18nProvider lang={lang} messages={dictionary(lang)}>
          {children}
          <Pwa />
          <CapacitorBridge />
          {view && <FrameAgent />}
        </I18nProvider>
      </body>
    </html>
  );
}
