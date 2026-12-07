import { getLastDownload, startDownload } from "./downloader.js";
import {
  chooseScanResult,
  DEFAULT_SETTINGS,
  normalizeHttpUrl,
  normalizeSettings
} from "./utils.js";

async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return normalizeSettings(stored);
}

async function scanTab(tabId) {
  if (!Number.isInteger(tabId)) return { state: "unavailable" };

  try {
    const injections = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ["src/content.js"]
    });
    return chooseScanResult(injections);
  } catch (error) {
    return {
      state: "unavailable",
      reason: String(error?.message || error)
    };
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.local.get(DEFAULT_SETTINGS);
  await chrome.storage.local.set(normalizeSettings(current));
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    switch (message?.type) {
      case "SCAN_TAB":
        return scanTab(message.tabId);

      case "START_DOWNLOAD": {
        const url = normalizeHttpUrl(message.pdf?.url);
        if (!url) return { ok: false, error: "invalid_url" };
        const settings = await getSettings();
        const task = await startDownload({
          url,
          filename: message.pdf.filename,
          title: message.pdf.materialTitle,
          saveAs: settings.saveAs
        });
        return { ok: true, task };
      }

      case "OPEN_PDF": {
        const url = normalizeHttpUrl(message.url);
        if (!url) return { ok: false, error: "invalid_url" };
        await chrome.tabs.create({ url });
        return { ok: true };
      }

      case "GET_LAST_DOWNLOAD":
        return { ok: true, task: await getLastDownload() };

      default:
        return { ok: false, error: "unknown_message" };
    }
  })().then(sendResponse, (error) => sendResponse({
    ok: false,
    error: String(error?.message || error)
  }));

  return true;
});
