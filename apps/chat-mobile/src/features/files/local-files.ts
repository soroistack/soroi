import type { Account } from "~/features/account/account";
import type { Attachment } from "~/features/chat/types";
import { randomUUID } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import { shareAsync } from "expo-sharing";
import { authHeaders } from "~/features/sync/api";

// Files of messages that wait to be sent, and files opened from messages.
const outbox = () => new Directory(Paths.document, "outbox");
const opened = () => new Directory(Paths.cache, "opened");

/** Copies a picked file into the app, so it is there when the message is sent. */
export async function keepFile(uri: string) {
  const dir = outbox();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const copy = new File(dir, randomUUID());
  await new File(uri).copy(copy);
  return copy.uri;
}

export function dropFile(uri: string) {
  const file = new File(uri);
  if (file.exists) file.delete();
}

/** The request body of an upload. expo/fetch streams a File from disk. */
export async function fileBody(uri: string): Promise<Blob> {
  return new File(uri);
}

/** Downloads a file and hands it to the system's share sheet, where it opens or saves. */
export async function openFile(account: Account, file: Attachment) {
  const dir = new Directory(opened(), file.id);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const target = new File(dir, file.name);
  if (!target.exists)
    await File.downloadFileAsync(
      `${account.base}/api/files/${file.id}`,
      target,
      { headers: authHeaders(account) },
    );
  await shareAsync(target.uri, { mimeType: file.type });
}

/** The same for a file of an outside message. Its name comes with the answer. */
export async function openOutsideFile(
  account: Account,
  file: { id: string; path: string },
) {
  const dir = new Directory(opened(), file.id);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const target = await File.downloadFileAsync(account.base + file.path, dir, {
    headers: authHeaders(account),
    idempotent: true,
  });
  await shareAsync(target.uri);
}

export function wipeFiles() {
  // expo-image keeps the channels' pictures on disk by itself.
  void Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]);
  for (const dir of [outbox(), opened()]) if (dir.exists) dir.delete();
}
