const session = {};
const listeners = {};
const cancelled = [];
const sentMessages = [];
let nextDownload = {
  id: 42,
  state: "in_progress",
  error: null
};

const read = (keyOrDefaults) => {
  if (typeof keyOrDefaults === "string") {
    return { [keyOrDefaults]: session[keyOrDefaults] };
  }
  return Object.fromEntries(Object.keys(keyOrDefaults || {}).map((key) => [
    key,
    session[key] ?? keyOrDefaults[key]
  ]));
};

globalThis.chrome = {
  runtime: {
    id: "test-extension",
    sendMessage(message) {
      sentMessages.push(message);
      return Promise.resolve();
    }
  },
  storage: {
    session: {
      get: (keyOrDefaults) => Promise.resolve(read(keyOrDefaults)),
      set: (values) => Promise.resolve(Object.assign(session, values))
    }
  },
  downloads: {
    download: () => Promise.resolve(nextDownload.id),
    search: ({ id }) => Promise.resolve(id === nextDownload.id ? [{ ...nextDownload }] : []),
    cancel: (id) => {
      cancelled.push(id);
      return Promise.resolve();
    },
    onDeterminingFilename: {
      addListener(listener) { listeners.onDeterminingFilename = listener; }
    },
    onChanged: {
      addListener(listener) { listeners.onChanged = listener; }
    }
  }
};

const { getLastDownload, startDownload } = await import("../src/downloader.js");

const assert = (condition, message = "assertion failed") => {
  if (!condition) throw new Error(message);
};

const waitFor = async (predicate) => {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error("timed out waiting for asynchronous download event");
};

const task = await startDownload({
  url: "https://media.example.edu/chapter",
  filename: "Chapter 7",
  title: "Chapter 7"
});
assert(task.id === 42 && task.state === "in_progress", "download was not started");
assert(task.filename === "Chapter 7.pdf", "download filename was not sanitized");

let suggestion;
listeners.onDeterminingFilename({
  id: 42,
  byExtensionId: "test-extension",
  url: "https://media.example.edu/chapter",
  finalUrl: "https://media.example.edu/chapter",
  mime: "text/html"
}, (value) => { suggestion = value; });

await waitFor(() => cancelled.includes(42));
const rejected = await getLastDownload();
assert(rejected.state === "interrupted" && rejected.error === "not_pdf", "HTML response was not rejected");
assert(suggestion?.filename === "Chapter 7.pdf", "filename was not suggested");

nextDownload = { id: 43, state: "complete", error: null };
const completed = await startDownload({
  url: "https://media.example.edu/chapter-8.pdf",
  filename: "Chapter 8"
});
assert(completed.state === "complete", "already-complete download was not reconciled");

listeners.onChanged({ id: 43, error: { current: "NETWORK_FAILED" } });
await waitFor(() => sentMessages.at(-1)?.task?.error === "network");
const interrupted = await getLastDownload();
assert(interrupted.state === "interrupted" && interrupted.error === "network", "interrupt reason was not mapped");

console.log("✓ downloader tracks, validates, and reconciles browser downloads");
