import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/content.js", import.meta.url), "utf8");
const iframe = {
  id: "pdf-viewer",
  name: "",
  title: "PDF viewer",
  src: "https://lms.example.edu/pdfjs/viewer.html?file=https%3A%2F%2Fmedia.example.edu%2Fchapter-7.pdf"
};
const title = { textContent: "普通物理 — 第七章" };
const documentMock = {
  title: "普通物理 | TronClass",
  body: { innerText: "課程 教材" },
  scripts: [],
  querySelector(selector) {
    if (selector === "[data-testid='activity-title']") return title;
    if (selector === "meta[name='application-name']") return { content: "TronClass" };
    if (selector === "iframe#pdf-viewer") return iframe;
    return null;
  },
  querySelectorAll(selector) {
    if (selector === "iframe[src]") return [iframe];
    return [];
  }
};
const locationMock = {
  href: "https://lms.example.edu/course/physics/material/7",
  hostname: "lms.example.edu",
  pathname: "/course/physics/material/7"
};

const execute = new Function("document", "location", `return ${source}`);
const result = execute(documentMock, locationMock);

if (!result.isTronClass) throw new Error("TronClass page was not recognized");
if (result.materialTitle !== "普通物理 — 第七章") throw new Error("material title was not extracted");
if (result.candidates.length !== 1) throw new Error("PDF viewer candidate was not found");
if (result.candidates[0].url !== "https://media.example.edu/chapter-7.pdf") {
  throw new Error("encoded PDF URL was not decoded");
}
if (result.candidates[0].priority !== 100) throw new Error("pdf-viewer should have highest priority");

const endpointLink = {
  href: "https://lms.example.edu/api/files/123/download",
  textContent: "下載教材",
  getAttribute: () => null,
  hasAttribute: () => false
};
const linkDocumentMock = {
  ...documentMock,
  querySelector(selector) {
    if (selector === "meta[name='application-name']") return { content: "TronClass" };
    return null;
  },
  querySelectorAll(selector) {
    if (selector === "a[href]") return [endpointLink];
    return [];
  }
};
const linkResult = execute(linkDocumentMock, locationMock);
if (linkResult.candidates[0]?.url !== endpointLink.href) {
  throw new Error("PDF download endpoint without a .pdf suffix was not detected");
}

const samePageDocumentMock = {
  ...linkDocumentMock,
  querySelectorAll(selector) {
    if (selector === "a[href]") return [{
      ...endpointLink,
      href: `${locationMock.href}#download`
    }];
    return [];
  }
};
if (execute(samePageDocumentMock, locationMock).candidates.length !== 0) {
  throw new Error("same-page controls must not be treated as downloadable files");
}

console.log("✓ injected scanner recognizes viewers and extensionless PDF download links");
