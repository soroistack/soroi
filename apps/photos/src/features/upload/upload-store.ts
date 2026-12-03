import { useSyncExternalStore } from "react";

export type UploadStatus =
  | "waiting"
  | "uploading"
  | "added"
  | "duplicate"
  | "failed";

export type UploadEntry = {
  key: number;
  name: string;
  size: number;
  status: UploadStatus;
  loaded: number;
  message?: string;
};

type State = { entries: UploadEntry[]; open: boolean };

const PARALLEL = 3;
let state: State = { entries: [], open: false };
let nextKey = 1;
const files = new Map<number, File>();
const listeners = new Set<() => void>();
const finishedListeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function patch(key: number, change: Partial<UploadEntry>) {
  set({
    entries: state.entries.map((entry) =>
      entry.key === key ? { ...entry, ...change } : entry,
    ),
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useUploads() {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
}

// The shell reloads the page data when a batch is done.
export function onUploadsFinished(listener: () => void) {
  finishedListeners.add(listener);
  return () => {
    finishedListeners.delete(listener);
  };
}

// XMLHttpRequest, not fetch: only it reports upload progress.
function send(key: number, file: File) {
  return new Promise<void>((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", "/api/upload");
    request.setRequestHeader(
      "content-type",
      file.type || "application/octet-stream",
    );
    request.setRequestHeader("x-file-name", encodeURIComponent(file.name));
    request.setRequestHeader("x-last-modified", String(file.lastModified));
    request.upload.onprogress = (event) => patch(key, { loaded: event.loaded });
    request.onload = () => {
      const body = (() => {
        try {
          return JSON.parse(request.responseText) as {
            status?: UploadStatus;
            message?: string;
          };
        } catch {
          return {};
        }
      })();
      if (request.status === 200)
        patch(key, {
          status: body.status === "duplicate" ? "duplicate" : "added",
          loaded: file.size,
        });
      else
        patch(key, {
          status: "failed",
          message: body.message ?? "The upload failed.",
        });
      resolve();
    };
    request.onerror = () => {
      patch(key, { status: "failed", message: "The connection broke." });
      resolve();
    };
    request.send(file);
  });
}

let running = 0;

function pump() {
  while (running < PARALLEL) {
    const next = state.entries.find((entry) => entry.status === "waiting");
    if (!next) break;
    const file = files.get(next.key)!;
    running += 1;
    patch(next.key, { status: "uploading" });
    void send(next.key, file).then(() => {
      files.delete(next.key);
      running -= 1;
      if (
        running === 0 &&
        !state.entries.some((entry) => entry.status === "waiting")
      ) {
        for (const listener of finishedListeners) listener();
      }
      pump();
    });
  }
}

const MEDIA_FILE =
  /\.(jpe?g|png|gif|webp|avif|heic|heif|tiff?|dng|cr2|cr3|nef|arw|raf|orf|rw2|mp4|m4v|mov|webm|mkv|3gp)$/i;

// Folders bring along sidecar files and .DS_Store. Only pictures and videos go up.
export function addUploads(list: Iterable<File>) {
  const added = [...list]
    .filter(
      (file) =>
        file.type.startsWith("image/") ||
        file.type.startsWith("video/") ||
        MEDIA_FILE.test(file.name),
    )
    .map((file) => {
      const key = nextKey++;
      files.set(key, file);
      return {
        key,
        name: file.name,
        size: file.size,
        status: "waiting" as const,
        loaded: 0,
      };
    });
  if (added.length === 0) return 0;
  const active = state.entries.filter(
    (entry) => entry.status === "waiting" || entry.status === "uploading",
  );
  set({
    entries: [...(active.length ? state.entries : []), ...added],
    open: true,
  });
  pump();
  return added.length;
}

export function closeUploads() {
  if (
    state.entries.some(
      (entry) => entry.status === "waiting" || entry.status === "uploading",
    )
  )
    return;
  set({ entries: [], open: false });
}
