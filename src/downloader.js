import {
  classifyMimeType,
  compactTimestampedEntries,
  friendlyDownloadError,
  normalizeHttpUrl,
  sanitizeFilename
} from "./utils.js";

const PENDING_KEY = "pendingDownloads";
const TASKS_KEY = "downloadTasks";
const LAST_KEY = "lastDownload";
const PENDING_MAX_AGE_MS = 15 * 60 * 1000;
const TASK_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_TASKS = 50;

async function readSession(key, fallback) {
  const result = await chrome.storage.session.get(key);
  return result[key] ?? fallback;
}

async function writeTask(task) {
  const tasks = compactTimestampedEntries(await readSession(TASKS_KEY, {}), {
    maxAgeMs: TASK_MAX_AGE_MS,
    maxEntries: MAX_TASKS - 1
  });
  tasks[String(task.id)] = task;
  await chrome.storage.session.set({ [TASKS_KEY]: tasks, [LAST_KEY]: task });
  broadcast(task);
  return task;
}

function broadcast(task) {
  chrome.runtime.sendMessage({ type: "DOWNLOAD_STATUS", task }).catch(() => {
    // The popup is usually closed while downloads continue.
  });
}

async function takePending(item) {
  const pending = compactTimestampedEntries(await readSession(PENDING_KEY, {}), {
    maxAgeMs: PENDING_MAX_AGE_MS,
    maxEntries: MAX_TASKS
  });
  const match = Object.values(pending)
    .sort((a, b) => b.createdAt - a.createdAt)
    .find((entry) => entry.url === item.url || entry.url === item.finalUrl);
  if (match) delete pending[match.token];
  await chrome.storage.session.set({ [PENDING_KEY]: pending });
  return match || null;
}

async function reconcileTask(task) {
  const [item] = await chrome.downloads.search({ id: task.id });
  if (!item || item.state === "in_progress") return task;

  if (item.state === "complete") {
    return writeTask({ ...task, state: "complete", error: null });
  }

  return writeTask({
    ...task,
    state: "interrupted",
    error: friendlyDownloadError(item.error)
  });
}

export async function startDownload({ url, filename, title, saveAs = false }) {
  const normalizedUrl = normalizeHttpUrl(url);
  if (!normalizedUrl) throw new Error("INVALID_URL");

  const token = crypto.randomUUID();
  const pending = compactTimestampedEntries(await readSession(PENDING_KEY, {}), {
    maxAgeMs: PENDING_MAX_AGE_MS,
    maxEntries: MAX_TASKS - 1
  });
  pending[token] = {
    token,
    url: normalizedUrl,
    filename: sanitizeFilename(filename || title),
    title: String(title || ""),
    createdAt: Date.now()
  };
  await chrome.storage.session.set({ [PENDING_KEY]: pending });

  try {
    const id = await chrome.downloads.download({
      url: normalizedUrl,
      filename: pending[token].filename,
      conflictAction: "uniquify",
      saveAs: Boolean(saveAs)
    });
    const existingTasks = await readSession(TASKS_KEY, {});
    if (existingTasks[String(id)]) return existingTasks[String(id)];
    const task = {
      ...pending[token],
      id,
      state: "in_progress",
      error: null
    };
    await writeTask(task);
    return await reconcileTask(task).catch(() => task);
  } catch (error) {
    const latest = await readSession(PENDING_KEY, {});
    delete latest[token];
    await chrome.storage.session.set({ [PENDING_KEY]: latest });
    throw error;
  }
}

export function getLastDownload() {
  return readSession(LAST_KEY, null);
}

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  if (item.byExtensionId !== chrome.runtime.id) return;

  (async () => {
    const pending = await takePending(item);
    if (!pending) {
      suggest();
      return;
    }

    const mimeKind = classifyMimeType(item.mime);
    if (mimeKind !== "pdf" && mimeKind !== "unknown") {
      suggest({ filename: pending.filename, conflictAction: "uniquify" });
      await chrome.downloads.cancel(item.id).catch(() => {});
      await writeTask({
        ...pending,
        id: item.id,
        state: "interrupted",
        error: "not_pdf",
        mime: item.mime
      });
      return;
    }

    suggest({ filename: pending.filename, conflictAction: "uniquify" });
  })().catch(() => suggest());

  return true;
});

chrome.downloads.onChanged.addListener((delta) => {
  if (!delta.state && !delta.error) return;

  (async () => {
    const tasks = await readSession(TASKS_KEY, {});
    const task = tasks[String(delta.id)];
    if (!task) return;

    if (delta.state?.current === "complete") {
      await writeTask({ ...task, state: "complete", error: null });
      return;
    }

    if (delta.state?.current === "interrupted" || delta.error?.current) {
      const currentError = task.error || friendlyDownloadError(delta.error?.current);
      await writeTask({ ...task, state: "interrupted", error: currentError });
    }
  })().catch(() => {});
});
