import type {
  MessageView,
  OutMessage,
  PickedFile,
} from "~/features/chat/types";
import { randomUUID } from "expo-crypto";
import { fromView } from "~/features/chat/merge";
import {
  changeChat,
  chat,
  flushChat,
  putMessages,
} from "~/features/chat/store";
import { dropFile, fileBody, keepFile } from "~/features/files/local-files";
import { isApiError, mutate, upload } from "~/features/sync/api";
import { setSyncStatus } from "~/features/sync/status";

// Messages wait here until the server has them, in the order they were written.

// The server deletes files without a message after a day.
const UPLOAD_VALID_MS = 20 * 60 * 60 * 1000;

let sending = false;
let again = false;

function changeItem(id: string, change: Partial<OutMessage>) {
  changeChat({
    outbox: chat().outbox.map((item) =>
      item.id === id ? { ...item, ...change } : item,
    ),
  });
  flushChat();
}

function removeItem(id: string) {
  const item = chat().outbox.find((entry) => entry.id === id);
  changeChat({ outbox: chat().outbox.filter((entry) => entry.id !== id) });
  flushChat();
  for (const file of item?.files ?? []) dropFile(file.uri);
}

/** Queues a message and sends it at once when there is a connection. */
export async function queueMessage(input: {
  channelId: string;
  parentId: string | null;
  body: string;
  files: PickedFile[];
}) {
  // The picker's copies are temporary. A message may wait for days.
  const files = await Promise.all(
    input.files.map(async (file) => ({
      ...file,
      uri: await keepFile(file.uri),
      uploaded: null,
    })),
  );
  const item: OutMessage = {
    ...input,
    files,
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    error: null,
  };
  changeChat({ outbox: [...chat().outbox, item] });
  flushChat();
  void sendOutbox();
}

async function uploadFiles(item: OutMessage) {
  const files = [...item.files];
  for (const [index, file] of files.entries()) {
    if (file.uploaded && Date.now() - file.uploaded.at < UPLOAD_VALID_MS)
      continue;
    const headers: Record<string, string> = {
      "Content-Type": file.type,
      "X-Channel-Id": item.channelId,
      "X-File-Name": encodeURIComponent(file.name),
    };
    if (file.width && file.height) {
      headers["X-Width"] = String(file.width);
      headers["X-Height"] = String(file.height);
    }
    const id = await upload(headers, await fileBody(file.uri));
    files[index] = { ...file, uploaded: { id, at: Date.now() } };
    changeItem(item.id, { files: [...files] });
  }
  return files.map((file) => file.uploaded!.id);
}

async function sendOne(item: OutMessage) {
  const attachmentIds = await uploadFiles(item);
  const asOf = Date.now();
  const saved = await mutate<MessageView>("messages.send", {
    id: item.id,
    channelId: item.channelId,
    parentId: item.parentId,
    body: item.body,
    attachmentIds,
  });
  putMessages(item.channelId, [fromView(saved, asOf)]);
  removeItem(item.id);
}

/** Sends what waits. Without a connection it stops; a refused message stays with its reason. */
export async function sendOutbox() {
  if (sending) {
    again = true;
    return;
  }
  sending = true;
  try {
    const tried = new Set<string>();
    for (;;) {
      const item = chat().outbox.find(
        (entry) => !entry.error && !tried.has(entry.id),
      );
      if (!item) break;
      tried.add(item.id);
      try {
        await sendOne(item);
      } catch (error) {
        if (isApiError(error, "network")) setSyncStatus({ online: false });
        if (!isApiError(error, "refused") && !isApiError(error, "failed"))
          break;
        changeItem(item.id, { error: (error as Error).message });
      }
    }
  } finally {
    sending = false;
  }
  if (again) {
    again = false;
    void sendOutbox();
  }
}

export function retryMessage(id: string) {
  changeItem(id, { error: null });
  void sendOutbox();
}

export function deleteQueued(id: string) {
  removeItem(id);
}
