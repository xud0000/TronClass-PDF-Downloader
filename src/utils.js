export const DEFAULT_SETTINGS = Object.freeze({
  theme: "system",
  saveAs: false
});

const THEMES = new Set(["system", "light", "dark"]);

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
// deno-lint-ignore no-control-regex -- Control characters are invalid in cross-platform filenames.
const INVALID_FILENAME_CHARS = /[<>:"/\\|?*\u0000-\u001f\u007f]/g;
const HTML_MIME_TYPES = new Set([
  "text/html",
  "application/xhtml+xml"
]);

export function normalizeSettings(value = {}) {
  return {
    theme: THEMES.has(value?.theme) ? value.theme : DEFAULT_SETTINGS.theme,
    saveAs: typeof value?.saveAs === "boolean" ? value.saveAs : DEFAULT_SETTINGS.saveAs
  };
}

export function compactTimestampedEntries(entries, {
  now = Date.now(),
  maxAgeMs = Infinity,
  maxEntries = 50
} = {}) {
  if (!entries || typeof entries !== "object" || Array.isArray(entries)) return {};

  const safeNow = Number.isFinite(now) ? now : Date.now();
  const safeMaxAge = Number.isFinite(maxAgeMs) && maxAgeMs >= 0 ? maxAgeMs : Infinity;
  const safeLimit = Number.isInteger(maxEntries) && maxEntries >= 0 ? maxEntries : 50;

  return Object.fromEntries(Object.entries(entries)
    .filter(([, entry]) => {
      const createdAt = Number(entry?.createdAt);
      return Number.isFinite(createdAt)
        && createdAt <= safeNow + 60_000
        && safeNow - createdAt <= safeMaxAge;
    })
    .sort(([, a], [, b]) => Number(b.createdAt) - Number(a.createdAt))
    .slice(0, safeLimit));
}

export function normalizeHttpUrl(value, base) {
  if (typeof value !== "string" || !value.trim()) return null;

  let input = value.trim();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (/^https?%(?:25)?3a/i.test(input)) {
      try {
        input = decodeURIComponent(input);
        continue;
      } catch {
        return null;
      }
    }
    try {
      const url = new URL(input, base);
      if (!["http:", "https:"].includes(url.protocol)) return null;
      if (url.username || url.password) return null;
      url.hash = "";
      return url.href;
    } catch {
      // A viewer can contain a double-encoded absolute URL.
    }

    try {
      const decoded = decodeURIComponent(input);
      if (decoded === input) break;
      input = decoded;
    } catch {
      break;
    }
  }

  return null;
}

export function extractPdfUrl(viewerUrl, baseUrl = viewerUrl) {
  const normalizedViewer = normalizeHttpUrl(viewerUrl, baseUrl);
  if (!normalizedViewer) return null;

  const viewer = new URL(normalizedViewer);
  const file = viewer.searchParams.get("file")?.trim();
  if (file) return normalizeHttpUrl(file, viewer.href);

  if (/\.pdf(?:$|[?#])/i.test(viewer.href) || viewer.searchParams.get("download")?.toLowerCase() === "pdf") {
    return viewer.href;
  }

  return null;
}

export function sanitizeFilename(value, fallback = "TronClass-material") {
  let filename = String(value || fallback)
    .normalize("NFKC")
    .replace(INVALID_FILENAME_CHARS, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+(\.pdf)$/i, "$1")
    .replace(/[. ]+$/g, "")
    .trim();

  if (!filename || WINDOWS_RESERVED.test(filename)) filename = fallback;
  filename = Array.from(filename).slice(0, 120).join("").replace(/[. ]+$/g, "");
  if (!/\.pdf$/i.test(filename)) filename += ".pdf";
  return filename;
}

export function classifyMimeType(value = "") {
  const mime = value.toLowerCase().split(";", 1)[0].trim();
  if (mime === "application/pdf") return "pdf";
  if (HTML_MIME_TYPES.has(mime)) return "html";
  if (mime === "application/json" || mime.endsWith("+json")) return "error";
  if (!mime || mime === "application/octet-stream") return "unknown";
  return "other";
}

export function chooseScanResult(injections = []) {
  const frames = injections
    .map((entry) => ({ frameId: entry.frameId, ...(entry.result || {}) }))
    .filter((entry) => !entry.error);
  const tronClass = frames.some((entry) => entry.isTronClass);
  const candidates = frames.flatMap((entry) =>
    (entry.candidates || []).map((candidate) => ({ ...candidate, frame: entry }))
  );

  candidates.sort((a, b) => (b.priority || 0) - (a.priority || 0));
  const selected = candidates.find((candidate) => normalizeHttpUrl(candidate.url));
  const topFrame = frames.find((entry) => entry.frameId === 0) || frames[0];

  if (!tronClass) return { state: "not_tronclass" };
  if (!selected) {
    return {
      state: "not_found",
      pageTitle: topFrame?.materialTitle || ""
    };
  }

  const url = normalizeHttpUrl(selected.url);
  if (!url) return { state: "invalid_url" };

  return {
    state: "ready",
    url,
    materialTitle: selected.title || topFrame?.materialTitle || selected.frame?.materialTitle || "TronClass material",
    courseTitle: topFrame?.courseTitle || selected.frame?.courseTitle || "",
    filename: sanitizeFilename(selected.title || topFrame?.materialTitle || selected.frame?.materialTitle),
    source: selected.source
  };
}

export function friendlyDownloadError(error) {
  const code = String(error || "").toUpperCase();
  if (code.includes("SERVER_FORBIDDEN")) return "forbidden";
  if (code.includes("SERVER_UNAUTHORIZED")) return "unauthorized";
  if (code.includes("SERVER_BAD_CONTENT") || code.includes("SERVER_FAILED")) return "server";
  if (code.includes("NETWORK")) return "network";
  if (code.includes("FILE")) return "filesystem";
  if (code.includes("USER_CANCELED")) return "cancelled";
  return "unknown";
}
