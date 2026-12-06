import { mutate, query } from "~/features/api/client";

// The e2e.* procedures of apps/secrets (SPEC.md "API"). Change this file when the router changes.

export type E2eAccount = {
  accountId: string;
  salt: string;
  encPublic: string;
  sigPublic: string;
  keyBundleSig: string;
  keyset: string;
  recoveryKeyset: string;
};

export type ServerKey = {
  keyVersion: number;
  inboxPublic: string;
  inboxPrivate: string;
  /** The key before this one, sealed with this one. */
  previousKey: string | null;
  /** This key sealed to me. Null when I got access after this key was made. */
  myGrant: string | null;
};

export type ServerItem = {
  id: string;
  version: number;
  keyVersion: number;
  blob: string;
  source: string;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
  deletedAt: string | null;
  valueChangedAt: string | null;
};

export type ServerVault = {
  id: string;
  kind: "personal" | "team";
  /** Plain text. Personal vaults are always "Personal". */
  name: string;
  canEdit: boolean;
  /** Null while the project is still sealed by the server and waits for its move to end-to-end. */
  keyVersion: number | null;
  rotateDue: boolean;
  keys: ServerKey[];
  items: ServerItem[];
  cursor: number;
};

export type PushItem = {
  id: string;
  vaultId: string;
  baseVersion: number;
  keyVersion: number;
  blob: string;
  valueChanged: boolean;
  deleted: boolean;
};

export type PushResult =
  | { id: string; status: "accepted"; version: number }
  | { id: string; status: "conflict" | "rejected"; reason: string };

export type HistoryRow = {
  itemId: string;
  version: number;
  keyVersion: number;
  blob: string;
  source: string;
  deleted: boolean;
  valueChanged: boolean;
  updatedBy: string;
  updatedAt: string;
};

export const e2e = {
  account: () => query<E2eAccount | null>("e2e.account.get"),
  pull: (cursors: Record<string, number>) =>
    query<{ vaults: ServerVault[] }>("e2e.sync.pull", { cursors }),
  push: (items: PushItem[], relayRequestId?: string) =>
    mutate<{ results: PushResult[] }>("e2e.sync.push", {
      items,
      relayRequestId,
    }),
  relayRespond: (input: {
    requestId: string;
    output?: unknown;
    error?: string;
  }) => mutate<{ accepted: boolean }>("e2e.relay.respond", input),
  /** Feeds the rotation list: an item someone opened is the first to change after they leave. */
  reportOpened: (itemId: string, how: "reveal" | "copy") =>
    void mutate("e2e.items.opened", { itemId, how }).catch(() => undefined),
  history: (itemId: string) =>
    query<HistoryRow[]>("e2e.items.history", { itemId }),

  // SPEC.md "Devices".
  registerDevice: (device: {
    deviceId: string;
    name: string;
    platform: "ios" | "android";
    devicePublic: string;
  }) => mutate<{ ok: true }>("e2e.devices.register", device),
  pair: (input: { deviceId: string; box: string }) =>
    mutate<{ ok: true }>("e2e.devices.pair", input),
  pairResult: (deviceId: string) =>
    query<{ box: string } | null>("e2e.devices.pairResult", { deviceId }),
};
