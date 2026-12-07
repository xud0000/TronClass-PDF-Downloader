const elements = {
  glass: document.querySelector("#glass"),
  status: document.querySelector("#status"),
  statusLine: document.querySelector("#status-line"),
  loading: document.querySelector("#loading"),
  result: document.querySelector("#result"),
  actions: document.querySelector("#actions"),
  empty: document.querySelector("#empty"),
  emptyTitle: document.querySelector("#empty-title"),
  emptyDescription: document.querySelector("#empty-description"),
  materialTitle: document.querySelector("#material-title"),
  courseTitle: document.querySelector("#course-title"),
  download: document.querySelector("#download"),
  open: document.querySelector("#open"),
  copy: document.querySelector("#copy"),
  emptyRescan: document.querySelector("#empty-rescan"),
  settings: document.querySelector("#settings"),
  notice: document.querySelector("#notice")
};

let pdf = null;
let scanning = false;

const message = (key, substitutions) => chrome.i18n.getMessage(key, substitutions) || key;

function localizeDocument() {
  document.documentElement.lang = chrome.i18n.getUILanguage().replace("_", "-");
  document.title = message("extensionName");
  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = message(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll("[data-i18n-aria]")) {
    element.setAttribute("aria-label", message(element.dataset.i18nAria));
  }
  document.querySelector("[data-version]").textContent = `v${chrome.runtime.getManifest().version}`;
}

function setStatus(key, state = "checking") {
  elements.status.textContent = message(key);
  elements.statusLine.dataset.state = state;
}

function setNotice(key = "", state = "") {
  elements.notice.textContent = key ? message(key) : "";
  elements.notice.dataset.state = state;
}

function showView(name) {
  elements.loading.hidden = name !== "loading";
  elements.result.hidden = name !== "result";
  elements.actions.hidden = name !== "result";
  elements.empty.hidden = name !== "empty";
}

function showEmpty(state) {
  const content = {
    not_tronclass: ["notTronClass", "notTronClassDescription"],
    not_found: ["pdfNotFound", "pdfNotFoundDescription"],
    invalid_url: ["invalidPdf", "invalidPdfDescription"],
    unavailable: ["cannotAccessPage", "cannotAccessPageDescription"]
  }[state] || ["pdfNotFound", "pdfNotFoundDescription"];
  elements.emptyTitle.textContent = message(content[0]);
  elements.emptyDescription.textContent = message(content[1]);
  setStatus(content[0], "error");
  showView("empty");
}

function showPdf(result) {
  pdf = result;
  elements.download.disabled = false;
  elements.download.dataset.loading = "false";
  elements.materialTitle.textContent = result.materialTitle || message("untitledMaterial");
  elements.courseTitle.textContent = result.courseTitle || message("tronClassMaterial");
  setStatus("pdfDetected", "ready");
  setNotice();
  showView("result");
}

async function scan() {
  if (scanning) return;
  scanning = true;
  pdf = null;
  showView("loading");
  setStatus("detectingPdf", "checking");
  setNotice();

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:/i.test(tab.url || "")) {
      showEmpty("unavailable");
      return;
    }
    const result = await chrome.runtime.sendMessage({ type: "SCAN_TAB", tabId: tab.id });
    if (result?.state === "ready") {
      showPdf(result);
      try {
        const latest = await chrome.runtime.sendMessage({ type: "GET_LAST_DOWNLOAD" });
        if (latest?.task?.url === result.url) updateDownloadStatus(latest.task);
      } catch {
        // A status lookup is optional; keep the successfully detected PDF visible.
      }
    } else {
      showEmpty(result?.state || "unavailable");
    }
  } catch {
    showEmpty("unavailable");
  } finally {
    scanning = false;
  }
}

function updateDownloadStatus(task) {
  if (!pdf || task?.url !== pdf.url) return;
  elements.download.disabled = task.state === "in_progress";
  elements.download.dataset.loading = String(task.state === "in_progress");

  if (task.state === "in_progress") {
    setStatus("downloading", "downloading");
    setNotice("downloadContinues", "");
  } else if (task.state === "complete") {
    setStatus("downloadComplete", "complete");
    setNotice("downloadCompleteDescription", "success");
  } else if (task.state === "interrupted") {
    const key = {
      not_pdf: "errorNotPdf",
      forbidden: "errorForbidden",
      unauthorized: "errorUnauthorized",
      network: "errorNetwork",
      filesystem: "errorFilesystem",
      cancelled: "errorCancelled",
      server: "errorServer"
    }[task.error] || "errorUnknown";
    setStatus("downloadFailed", "error");
    setNotice(key, "error");
  }
}

async function startDownload() {
  if (!pdf) return;
  elements.download.disabled = true;
  elements.download.dataset.loading = "true";
  setStatus("preparingDownload", "downloading");
  setNotice();
  try {
    const response = await chrome.runtime.sendMessage({ type: "START_DOWNLOAD", pdf });
    if (!response?.ok) throw new Error(response?.error);
    updateDownloadStatus(response.task);
  } catch {
    elements.download.disabled = false;
    elements.download.dataset.loading = "false";
    setStatus("downloadFailed", "error");
    setNotice("errorStartDownload", "error");
  }
}

async function openPdf() {
  if (!pdf) return;
  try {
    const response = await chrome.runtime.sendMessage({ type: "OPEN_PDF", url: pdf.url });
    if (!response?.ok) setNotice("errorOpenFile", "error");
  } catch {
    setNotice("errorOpenFile", "error");
  }
}

async function copyUrl() {
  if (!pdf) return;
  try {
    await navigator.clipboard.writeText(pdf.url);
    const label = elements.copy.querySelector("span");
    label.textContent = message("copied");
    setNotice("urlCopied", "success");
    globalThis.setTimeout(() => { label.textContent = message("copyUrl"); }, 1400);
  } catch {
    setNotice("errorCopy", "error");
  }
}

function setupReflection() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  elements.glass.addEventListener("pointermove", (event) => {
    const bounds = elements.glass.getBoundingClientRect();
    elements.glass.style.setProperty("--mx", `${event.clientX - bounds.left}px`);
    elements.glass.style.setProperty("--my", `${event.clientY - bounds.top}px`);
  });
}

chrome.runtime.onMessage.addListener((event) => {
  if (event?.type === "DOWNLOAD_STATUS") updateDownloadStatus(event.task);
});

elements.download.addEventListener("click", startDownload);
elements.open.addEventListener("click", openPdf);
elements.copy.addEventListener("click", copyUrl);
elements.emptyRescan.addEventListener("click", scan);
elements.settings.addEventListener("click", () => chrome.runtime.openOptionsPage());

localizeDocument();
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
chrome.storage.local.get({ theme: "system" }).catch(() => ({ theme: "system" })).then(({ theme }) => {
  const selectedTheme = ["system", "light", "dark"].includes(theme) ? theme : "system";
  const applyTheme = () => {
    document.documentElement.dataset.theme = selectedTheme === "system"
      ? (systemTheme.matches ? "dark" : "light")
      : selectedTheme;
  };
  applyTheme();
  if (selectedTheme === "system") systemTheme.addEventListener("change", applyTheme);
});
setupReflection();
scan();
