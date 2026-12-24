import type { Account } from "~/features/account/account";
import type { Attachment } from "~/features/chat/types";
import { authHeaders } from "~/features/sync/api";

// Expo web is for testing only. Picked files are blob addresses that live until the page reloads.

export async function keepFile(uri: string) {
  return uri;
}

export function dropFile(uri: string) {
  URL.revokeObjectURL(uri);
}

export async function fileBody(uri: string) {
  return (await fetch(uri)).blob();
}

export async function openFile(account: Account, file: Attachment) {
  const res = await fetch(`${account.base}/api/files/${file.id}`, {
    headers: authHeaders(account),
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await res.blob());
  link.download = file.name;
  link.click();
}

export async function openOutsideFile(
  account: Account,
  file: { id: string; path: string },
) {
  const res = await fetch(account.base + file.path, {
    headers: authHeaders(account),
  });
  if (!res.ok) throw new Error("The file did not open.");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await res.blob());
  link.download = file.id;
  link.click();
}

export function wipeFiles() {}
