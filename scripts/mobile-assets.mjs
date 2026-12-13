import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const icon512 = path.join(root, "public", "icons", "icon-512.png");
const maskable512 = path.join(root, "public", "icons", "maskable-512.png");
const icon192 = path.join(root, "public", "icons", "icon-192.png");

const resDir = path.join(root, "android", "app", "src", "main", "res");
const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim() || "";

// Stamp live server URL into mobile-shell assets so offline.html retry navigates back to Cloud Run.
for (const file of ["index.html", "offline.html"]) {
  const srcPath = path.join(root, "mobile-shell", file);
  const targetAssets = path.join(root, "android", "app", "src", "main", "assets", "public", file);
  if (fs.existsSync(srcPath) && fs.existsSync(path.dirname(targetAssets))) {
    const html = fs.readFileSync(srcPath, "utf8").replaceAll("__CAPACITOR_SERVER_URL__", serverUrl);
    fs.writeFileSync(targetAssets, html, "utf8");
  }
}

if (!fs.existsSync(resDir)) {
  console.log("mobile-assets: android/ not found yet, skipping Android resource copy.");
  process.exit(0);
}

const mipmaps = ["mipmap-mdpi", "mipmap-hdpi", "mipmap-xhdpi", "mipmap-xxhdpi", "mipmap-xxxhdpi"];
for (const dir of mipmaps) {
  const outDir = path.join(resDir, dir);
  fs.mkdirSync(outDir, { recursive: true });
  const launcherSrc = dir === "mipmap-mdpi" || dir === "mipmap-hdpi" ? icon192 : icon512;
  if (fs.existsSync(launcherSrc)) {
    fs.copyFileSync(launcherSrc, path.join(outDir, "ic_launcher.png"));
    fs.copyFileSync(launcherSrc, path.join(outDir, "ic_launcher_round.png"));
  }
  if (fs.existsSync(maskable512)) {
    fs.copyFileSync(maskable512, path.join(outDir, "ic_launcher_foreground.png"));
  }
}

// Branded purple background for adaptive icon and splash screen.
const valuesDir = path.join(resDir, "values");
fs.mkdirSync(valuesDir, { recursive: true });
const bgXml = path.join(valuesDir, "ic_launcher_background.xml");
fs.writeFileSync(
  bgXml,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#5A4FD8</color>\n</resources>\n`,
  "utf8",
);

const drawableDirs = [
  "drawable",
  "drawable-port-mdpi",
  "drawable-port-hdpi",
  "drawable-port-xhdpi",
  "drawable-port-xxhdpi",
  "drawable-port-xxxhdpi",
  "drawable-land-mdpi",
  "drawable-land-hdpi",
  "drawable-land-xhdpi",
  "drawable-land-xxhdpi",
  "drawable-land-xxxhdpi",
];
for (const dir of drawableDirs) {
  const outDir = path.join(resDir, dir);
  if (fs.existsSync(outDir) && fs.existsSync(icon512)) {
    fs.copyFileSync(icon512, path.join(outDir, "splash.png"));
  }
}

console.log("mobile-assets: Android launcher icons, splash and shell URL synced.");
