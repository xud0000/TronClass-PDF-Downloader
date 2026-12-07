import { DEFAULT_SETTINGS, normalizeSettings } from "../src/utils.js";

const message = (key) => chrome.i18n.getMessage(key) || key;
let savedTimer;

for (const element of document.querySelectorAll("[data-i18n]")) {
  element.textContent = message(element.dataset.i18n);
}
document.documentElement.lang = chrome.i18n.getUILanguage().replace("_", "-");
document.title = `${message("settingsTitle")} — ${message("extensionName")}`;
document.querySelector("[data-version]").textContent = `v${chrome.runtime.getManifest().version}`;

function applyTheme(theme) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

function showSaved(key = "settingsSaved", state = "success") {
  const status = document.querySelector("#saved");
  status.textContent = message(key);
  status.dataset.state = state;
  globalThis.clearTimeout(savedTimer);
  savedTimer = globalThis.setTimeout(() => { status.textContent = ""; }, 1400);
}

async function save() {
  const theme = document.querySelector("input[name='theme']:checked")?.value || "system";
  const saveAs = document.querySelector("#save-as").checked;
  try {
    await chrome.storage.local.set({ theme, saveAs });
    applyTheme(theme);
    showSaved();
  } catch {
    showSaved("settingsSaveFailed", "error");
  }
}

let settings;
try {
  settings = normalizeSettings(await chrome.storage.local.get(DEFAULT_SETTINGS));
} catch {
  settings = normalizeSettings();
  showSaved("settingsLoadFailed", "error");
}
document.querySelector(`input[name='theme'][value='${settings.theme}']`).checked = true;
document.querySelector("#save-as").checked = settings.saveAs;
applyTheme(settings.theme);

document.querySelectorAll("input").forEach((input) => input.addEventListener("change", save));
