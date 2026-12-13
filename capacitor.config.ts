import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "kz.nazar.app",
  appName: "Nazar",
  webDir: "mobile-shell",
  android: {
    allowMixedContent: false,
    backgroundColor: "#f6f5fb",
  },
  ...(serverUrl
    ? {
        server: {
          url: serverUrl,
          cleartext: serverUrl.startsWith("http://"),
          allowNavigation: ["*.run.app", "*.web.app", "*.firebaseapp.com", "localhost", "10.0.2.2"],
          errorPath: "offline.html",
        },
      }
    : {}),
  plugins: {
    SplashScreen: {
      launchShowDuration: 6000,
      launchAutoHide: true,
      backgroundColor: "#5a4fd8",
      androidScaleType: "CENTER_INSIDE",
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: "#f6f5fb",
    },
  },
};

export default config;
