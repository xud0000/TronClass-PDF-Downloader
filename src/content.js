(() => {
  const cleanText = (value) => String(value || "").replace(/\s+/g, " ").trim();

  const normalizeUrl = (value, base = location.href) => {
    if (!value) return null;
    let input = String(value).trim();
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
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
        url.hash = "";
        return url.href;
      } catch {
        try {
          const decoded = decodeURIComponent(input);
          if (decoded === input) return null;
          input = decoded;
        } catch {
          return null;
        }
      }
    }
    return null;
  };

  const fromViewer = (source, base = location.href, explicitPdf = false) => {
    const normalized = normalizeUrl(source, base);
    if (!normalized) return null;
    const url = new URL(normalized);
    const file = url.searchParams.get("file")?.trim();
    if (file) return normalizeUrl(file, url.href);
    if (/\.pdf(?:$|[?#])/i.test(url.href) || url.searchParams.get("download")?.toLowerCase() === "pdf") {
      return url.href;
    }
    if (explicitPdf) return url.href;
    return null;
  };

  const firstText = (selectors) => {
    for (const selector of selectors) {
      const text = cleanText(document.querySelector(selector)?.textContent);
      if (text && text.length <= 240) return text;
    }
    return "";
  };

  const stripSiteName = (title) => cleanText(title)
    .replace(/\s*[|｜–—-]\s*TronClass.*$/i, "")
    .replace(/\s*[|｜–—-]\s*課程.*$/i, "");

  const materialTitle = stripSiteName(firstText([
    "[data-testid='activity-title']",
    ".activity-title",
    ".resource-title",
    ".content-title",
    ".modal-title",
    "main h1",
    "main h2",
    "h1"
  ]) || document.title);

  const courseTitle = firstText([
    "[data-testid='course-name']",
    ".course-name",
    ".course-title",
    ".breadcrumb li:nth-last-child(2)",
    "[class*='courseName']"
  ]);

  const pageText = cleanText(document.body?.innerText).slice(0, 4000);
  const appName = cleanText(document.querySelector("meta[name='application-name']")?.content);
  const generator = cleanText(document.querySelector("meta[name='generator']")?.content);
  const hostSignal = /(^|\.)tronclass\./i.test(location.hostname) || /tronclass/i.test(location.hostname);
  const brandSignal = /tronclass/i.test(`${document.title} ${appName} ${generator}`);
  const assetSignal = [...document.scripts, ...document.querySelectorAll("link[href]")]
    .some((node) => /tronclass/i.test(node.src || node.href || ""));
  const routeSignal = /\/(course|user|activity|resource|learning-activity|api)\b/i.test(location.pathname)
    && /(?:課程|教材|course|material)/i.test(pageText);
  const pdfViewerSignal = Boolean(document.querySelector("iframe#pdf-viewer"));
  const isTronClass = hostSignal || brandSignal || assetSignal || (routeSignal && pdfViewerSignal);

  const candidates = [];
  const seen = new Set();
  const addCandidate = (value, source, priority, title = materialTitle, explicitPdf = false) => {
    const url = fromViewer(value, location.href, explicitPdf);
    if (!url || seen.has(url)) return;
    seen.add(url);
    candidates.push({ url, source, priority, title });
  };

  addCandidate(location.href, "page", 60);

  for (const frame of document.querySelectorAll("iframe[src]")) {
    const id = frame.id?.toLowerCase();
    const likelyViewer = id === "pdf-viewer" || /pdf|viewer/i.test(`${id} ${frame.name} ${frame.title} ${frame.src}`);
    if (likelyViewer) addCandidate(frame.src, id === "pdf-viewer" ? "pdf-viewer" : "iframe", id === "pdf-viewer" ? 100 : 80);
  }

  for (const element of document.querySelectorAll("embed[src], object[data]")) {
    const value = element.src || element.data;
    const type = element.type?.toLowerCase();
    if (type === "application/pdf" || /\.pdf(?:$|[?#])/i.test(value || "")) {
      addCandidate(value, "embedded-pdf", 75, materialTitle, type === "application/pdf");
    }
  }

  for (const link of document.querySelectorAll("a[href]")) {
    const hasDownload = link.hasAttribute("download");
    const looksLikePdf = /\.pdf(?:$|[?#])/i.test(link.href)
      || /(?:download|pdf|下載)/i.test(`${link.textContent} ${link.getAttribute("download") || ""}`);
    const linkUrl = normalizeUrl(link.href);
    const isCurrentPage = linkUrl === normalizeUrl(location.href);
    if ((hasDownload || looksLikePdf) && linkUrl && !isCurrentPage) {
      addCandidate(
        linkUrl,
        "pdf-link",
        40,
        cleanText(link.textContent) || materialTitle,
        hasDownload || looksLikePdf
      );
    }
  }

  return {
    isTronClass,
    materialTitle,
    courseTitle,
    candidates,
    href: location.href
  };
})();
