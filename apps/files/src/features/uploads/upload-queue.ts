// Uploads run outside React: the tray reads this store with useSyncExternalStore, so a page change
// does not stop an upload.

export type UploadTask = {
  id: string;
  name: string;
  size: number;
  loaded: number;
  status: "waiting" | "uploading" | "done" | "failed";
  error?: string;
};

/** A file and its folders below the upload target, from a folder pick or a drop. */
export type PickedFile = { file: File; path: string[] };

export type UploadTarget = {
  parentId: string | null;
  // A share link token, for visitors of an edit link.
  token?: string;
};

let tasks: UploadTask[] = [];
const listeners = new Set<() => void>();

function emit() {
  tasks = [...tasks];
  for (const listener of listeners) listener();
}

export function subscribeUploads(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function uploadTasks() {
  return tasks;
}

const NO_TASKS: UploadTask[] = [];

export function noUploadTasks() {
  return NO_TASKS;
}

export function clearFinished() {
  tasks = tasks.filter(
    (task) => task.status === "waiting" || task.status === "uploading",
  );
  emit();
}

function update(id: string, change: Partial<UploadTask>) {
  const task = tasks.find((row) => row.id === id);
  if (task) Object.assign(task, change);
  emit();
}

function send(
  task: UploadTask,
  file: File,
  target: UploadTarget,
  parentId: string | null,
) {
  const params = new URLSearchParams({ name: file.name });
  if (parentId) params.set("parentId", parentId);
  if (target.token) params.set("s", target.token);
  return new Promise<void>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/upload?${params}`);
    xhr.setRequestHeader(
      "content-type",
      file.type || "application/octet-stream",
    );
    xhr.upload.onprogress = (event) =>
      update(task.id, { loaded: event.loaded });
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        update(task.id, { status: "done", loaded: task.size });
      } else {
        let message = "The upload failed. Try again.";
        try {
          message =
            (JSON.parse(xhr.responseText) as { message?: string }).message ??
            message;
        } catch {
          // The server sent no JSON, so the fixed text stays.
        }
        update(task.id, { status: "failed", error: message });
      }
      resolve();
    };
    xhr.onerror = () => {
      update(task.id, {
        status: "failed",
        error: "The connection broke. Try again.",
      });
      resolve();
    };
    update(task.id, { status: "uploading" });
    xhr.send(file);
  });
}

/**
 * Uploads files into the target folder, three at a time. Folders of a folder upload are made
 * first, one path at a time, with `ensurePath`. `onChange` runs after each finished file.
 */
export async function uploadAll(
  files: PickedFile[],
  target: UploadTarget,
  ensurePath: (path: string[]) => Promise<string | null>,
  onChange: () => void,
) {
  const added = files.map(({ file, path }) => ({
    file,
    path,
    task: {
      id: crypto.randomUUID(),
      name: [...path, file.name].join("/"),
      size: file.size,
      loaded: 0,
      status: "waiting" as const,
    },
  }));
  tasks.push(...added.map((row) => row.task));
  emit();

  const folders = new Map<string, Promise<string | null>>();
  const folderOf = (path: string[]) => {
    if (path.length === 0) return Promise.resolve(target.parentId);
    const key = path.join("/");
    let found = folders.get(key);
    if (!found) {
      found = ensurePath(path);
      folders.set(key, found);
    }
    return found;
  };

  let next = 0;
  async function worker() {
    while (next < added.length) {
      const row = added[next++]!;
      try {
        const parentId = await folderOf(row.path);
        await send(row.task, row.file, target, parentId);
      } catch (error) {
        update(row.task.id, {
          status: "failed",
          error: error instanceof Error ? error.message : "The upload failed.",
        });
      }
      onChange();
    }
  }
  await Promise.all([worker(), worker(), worker()]);
}

/** Files of an <input type="file">. A folder pick fills webkitRelativePath. */
export function pickedFiles(list: FileList | null): PickedFile[] {
  return [...(list ?? [])].map((file) => ({
    file,
    path: file.webkitRelativePath
      ? file.webkitRelativePath.split("/").slice(0, -1)
      : [],
  }));
}

function readAll(reader: FileSystemDirectoryReader) {
  return new Promise<FileSystemEntry[]>((resolve, reject) => {
    const all: FileSystemEntry[] = [];
    // readEntries returns up to 100 entries per call, so it runs until it returns none.
    const more = () =>
      reader.readEntries((batch) => {
        if (batch.length === 0) return resolve(all);
        all.push(...batch);
        more();
      }, reject);
    more();
  });
}

async function walk(entry: FileSystemEntry, path: string[], out: PickedFile[]) {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) =>
      (entry as FileSystemFileEntry).file(resolve, reject),
    );
    out.push({ file, path });
    return;
  }
  if (entry.isDirectory) {
    const children = await readAll(
      (entry as FileSystemDirectoryEntry).createReader(),
    );
    for (const child of children) await walk(child, [...path, entry.name], out);
  }
}

/** Files and folders dropped from the computer, with their folder paths. */
export async function droppedFiles(data: DataTransfer) {
  const entries = [...data.items]
    .filter((item) => item.kind === "file")
    .map((item) => item.webkitGetAsEntry())
    .filter((entry): entry is FileSystemEntry => entry !== null);
  const out: PickedFile[] = [];
  for (const entry of entries) await walk(entry, [], out);
  return out;
}
