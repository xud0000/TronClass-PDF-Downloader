import {
  chooseScanResult,
  classifyMimeType,
  compactTimestampedEntries,
  extractPdfUrl,
  normalizeHttpUrl,
  normalizeSettings,
  sanitizeFilename
} from "../src/utils.js";

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const assert = (condition, message = "assertion failed") => {
  if (!condition) throw new Error(message);
};

test("extracts an encoded viewer file parameter", () => {
  const viewer = "https://lms.example.edu/viewer.html?file=https%3A%2F%2Fmedia.example.edu%2F%E7%89%A9%E7%90%86.pdf%3Ftoken%3Da%252Fb";
  assert(extractPdfUrl(viewer) === "https://media.example.edu/%E7%89%A9%E7%90%86.pdf?token=a%2Fb");
});

test("extracts a double-encoded absolute URL", () => {
  const viewer = "https://lms.example.edu/viewer?file=https%253A%252F%252Fmedia.example.edu%252Fchapter.pdf";
  assert(extractPdfUrl(viewer) === "https://media.example.edu/chapter.pdf");
});

test("rejects unsafe protocols and embedded credentials", () => {
  assert(normalizeHttpUrl("javascript:alert(1)") === null);
  assert(normalizeHttpUrl("https://user:pass@example.edu/file.pdf") === null);
});

test("creates a portable Unicode PDF filename", () => {
  assert(sanitizeFilename("普通物理：第七章 / 波動?.PDF") === "普通物理 第七章 波動.PDF");
  assert(sanitizeFilename("CON") === "TronClass-material.pdf");
});

test("classifies response MIME types", () => {
  assert(classifyMimeType("application/pdf; charset=binary") === "pdf");
  assert(classifyMimeType("text/html; charset=utf-8") === "html");
  assert(classifyMimeType("application/octet-stream") === "unknown");
  assert(classifyMimeType("application/vnd.openxmlformats-officedocument.wordprocessingml.document") === "other");
});

test("normalizes settings loaded from extension storage", () => {
  const valid = normalizeSettings({ theme: "dark", saveAs: true });
  assert(valid.theme === "dark" && valid.saveAs === true);

  const invalid = normalizeSettings({ theme: "neon", saveAs: "yes" });
  assert(invalid.theme === "system" && invalid.saveAs === false);
});

test("removes stale records and keeps the newest bounded entries", () => {
  const entries = {
    stale: { createdAt: 100 },
    first: { createdAt: 8_000 },
    second: { createdAt: 9_000 },
    future: { createdAt: 100_000 },
    invalid: { createdAt: "not-a-number" }
  };
  const compacted = compactTimestampedEntries(entries, {
    now: 10_000,
    maxAgeMs: 5_000,
    maxEntries: 1
  });
  assert(JSON.stringify(Object.keys(compacted)) === JSON.stringify(["second"]));
});

test("chooses the highest-priority PDF from accessible frames", () => {
  const result = chooseScanResult([
    { frameId: 0, result: { isTronClass: true, materialTitle: "普通物理", courseTitle: "物理一", candidates: [] } },
    { frameId: 2, result: { isTronClass: false, candidates: [
      { url: "https://media.example.edu/ch7.pdf", source: "pdf-viewer", priority: 100, title: "第七章" }
    ] } }
  ]);
  assert(result.state === "ready");
  assert(result.filename === "第七章.pdf");
  assert(result.courseTitle === "物理一");
});

let failed = 0;
for (const { name, fn } of tests) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`✗ ${name}\n  ${error.message}`);
  }
}
if (failed) throw new Error(`${failed} test(s) failed`);
