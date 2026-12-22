import type {
  Access,
  RollItem,
  RollPart,
} from "~/features/backup/camera-roll.shared";

export type {
  Access,
  RollItem,
  RollPart,
} from "~/features/backup/camera-roll.shared";

// A browser has no camera roll. The browser build is for testing only: a small server
// (EXPO_PUBLIC_TEST_ROLL) plays the phone's library and answers these calls.

const ROLL = process.env.EXPO_PUBLIC_TEST_ROLL ?? "";

export const phoneAsksBeforeDelete = true;

async function ask<T>(path: string, init?: RequestInit) {
  const res = await fetch(`${ROLL}${path}`, init);
  if (!res.ok) throw new Error(await res.text());
  return (await res.json()) as T;
}

export async function rollAccess() {
  return (await ask<{ access: Access }>("/access")).access;
}

export async function askRollAccess() {
  return (await ask<{ access: Access }>("/access", { method: "POST" })).access;
}

export async function listRoll() {
  const items = await ask<RollItem[]>("/items");
  return items.map((item) => ({ ...item, thumb: `${ROLL}${item.thumb}` }));
}

export async function partsOf(item: RollItem) {
  const parts = await ask<RollPart[]>(`/items/${item.id}/parts`);
  return parts.map((part) => ({ ...part, uri: `${ROLL}${part.uri}` }));
}

export function releaseParts(_parts: RollPart[]) {}

async function bytesOf(part: RollPart) {
  const res = await fetch(part.uri, { cache: "no-store" });
  if (!res.ok) throw new Error(`${part.name} could not be read.`);
  return res.arrayBuffer();
}

export async function hashOf(part: RollPart) {
  const digest = await crypto.subtle.digest("SHA-256", await bytesOf(part));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function sendPart(
  part: RollPart,
  url: string,
  headers: Record<string, string>,
  onProgress: (sent: number) => void,
  signal: AbortSignal,
) {
  const body = await bytesOf(part);
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    for (const [name, value] of Object.entries(headers))
      request.setRequestHeader(name, value);
    request.upload.onprogress = (event) => onProgress(event.loaded);
    request.onload = () =>
      resolve({ status: request.status, body: request.responseText });
    request.onerror = () => reject(new Error("The connection broke."));
    request.onabort = () => reject(new Error("The upload was stopped."));
    signal.addEventListener("abort", () => request.abort(), { once: true });
    request.send(body);
  });
}

export async function deleteFromPhone(ids: string[]) {
  await ask("/items", { method: "DELETE", body: JSON.stringify(ids) });
}

export function onRollChange(listener: () => void) {
  let last = "";
  const timer = setInterval(async () => {
    const next = await ask<RollItem[]>("/items").then(
      (items) => items.map((item) => `${item.id}@${item.modified}`).join(),
      () => last,
    );
    if (last && next !== last) listener();
    last = next;
  }, 2000);
  return () => clearInterval(timer);
}
