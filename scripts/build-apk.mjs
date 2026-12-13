import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = process.cwd();
const androidDir = path.join(root, "android");
if (!fs.existsSync(androidDir)) {
  console.error("android/ directory not found. Run `npx cap add android` first.");
  process.exit(1);
}

const env = { ...process.env };
const studioJbr = "C:\\Program Files\\Android\\Android Studio\\jbr";
if (!env.JAVA_HOME && fs.existsSync(path.join(studioJbr, "bin", "java.exe"))) {
  env.JAVA_HOME = studioJbr;
  env.PATH = `${path.join(studioJbr, "bin")}${path.delimiter}${env.PATH ?? ""}`;
}

const defaultSdk = path.join(os.homedir(), "AppData", "Local", "Android", "Sdk");
if (!env.ANDROID_HOME && fs.existsSync(defaultSdk)) {
  env.ANDROID_HOME = defaultSdk;
  env.ANDROID_SDK_ROOT = defaultSdk;
}

// Ensure android/local.properties points to SDK on Windows.
if (env.ANDROID_HOME) {
  const escaped = env.ANDROID_HOME.replace(/\\/g, "\\\\");
  fs.writeFileSync(path.join(androidDir, "local.properties"), `sdk.dir=${escaped}\n`, "utf8");
}

const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
console.log(`Building Android debug APK with JAVA_HOME=${env.JAVA_HOME ?? "(default)"} ...`);
const res = spawnSync(gradlew, ["assembleDebug", "--no-daemon"], {
  cwd: androidDir,
  env,
  stdio: "inherit",
  shell: process.platform === "win32",
});

if (res.status !== 0) {
  process.exit(res.status ?? 1);
}

const apkPath = path.join(androidDir, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
if (!fs.existsSync(apkPath)) {
  console.error("Build succeeded but APK not found at:", apkPath);
  process.exit(1);
}
const sizeMb = (fs.statSync(apkPath).size / (1024 * 1024)).toFixed(2);
console.log(`\nAPK ready: ${apkPath} (${sizeMb} MB)`);
