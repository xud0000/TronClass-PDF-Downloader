import { readFile } from "node:fs/promises";

const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"));
const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const expectedPermissions = ["activeTab", "scripting", "downloads", "storage"];

if (manifest.manifest_version !== 3) throw new Error("manifest_version must be 3");
if (manifest.version !== packageJson.version) throw new Error("manifest and package versions must match");
if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) throw new Error("version must use Semantic Versioning");
if (manifest.host_permissions?.length) throw new Error("persistent host permissions are not allowed");
if (JSON.stringify(manifest.permissions) !== JSON.stringify(expectedPermissions)) {
  throw new Error("unexpected extension permissions");
}

for (const locale of ["en", "zh_TW"]) {
  const source = await readFile(new URL(`../_locales/${locale}/messages.json`, import.meta.url), "utf8");
  JSON.parse(source);
}

const localeFiles = await Promise.all(["en", "zh_TW"].map(async (locale) => JSON.parse(
  await readFile(new URL(`../_locales/${locale}/messages.json`, import.meta.url), "utf8")
)));
const [englishKeys, chineseKeys] = localeFiles.map((messages) => Object.keys(messages).sort());
if (JSON.stringify(englishKeys) !== JSON.stringify(chineseKeys)) {
  throw new Error("locale message keys must stay in sync");
}

for (const page of ["popup/index.html", "options/index.html"]) {
  const html = await readFile(new URL(`../${page}`, import.meta.url), "utf8");
  for (const match of html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)) {
    if (!localeFiles.every((messages) => messages[match[1]]?.message)) {
      throw new Error(`${page} references missing locale key: ${match[1]}`);
    }
  }
}

console.log("✓ manifest and locale files are valid");
