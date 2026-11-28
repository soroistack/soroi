import type { Action } from "~/providers/hetzner/actions";
import type {
  StorageBoxClient,
  StorageBoxResponse,
} from "~/providers/hetzner/client";
import type { Clock } from "~/providers/hetzner/clock";
import type { Deprecation } from "~/providers/hetzner/resources/deprecation";
import type { Amount } from "~/providers/hetzner/resources/pricing";
import { ACTION_BATCH_SIZE } from "~/providers/hetzner/actions";
import { systemClock } from "~/providers/hetzner/clock";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";
import { toDeprecation } from "~/providers/hetzner/resources/deprecation";
import { decimalToCents } from "~/providers/hetzner/resources/pricing";

type RawStorageBox =
  StorageBoxResponse<"/storage_boxes">["storage_boxes"][number];
type RawStorageBoxType =
  StorageBoxResponse<"/storage_box_types">["storage_box_types"][number];
type RawSubaccount =
  StorageBoxResponse<"/storage_boxes/{id}/subaccounts">["subaccounts"][number];
type RawSnapshot =
  StorageBoxResponse<"/storage_boxes/{id}/snapshots">["snapshots"][number];
type RawAction =
  StorageBoxResponse<"/storage_boxes/actions">["actions"][number];

export interface StorageBoxAccess {
  reachableExternally: boolean;
  samba: boolean;
  ssh: boolean;
  webdav: boolean;
  zfs: boolean;
}

export interface SnapshotPlan {
  maxSnapshots: number;
  minute: number;
  hour: number;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
}

export interface StorageBox {
  id: number;
  name: string;
  status: RawStorageBox["status"];
  type: { name: string; sizeBytes: number; deprecation: Deprecation | null };
  location: string;
  username: string | null;
  server: string | null;
  access: StorageBoxAccess;
  snapshotPlan: SnapshotPlan | null;
  usage: { totalBytes: number; dataBytes: number; snapshotBytes: number };
  labels: Record<string, string>;
  protection: { delete: boolean };
  createdAt: string;
}

export interface StorageBoxType {
  name: string;
  description: string;
  sizeBytes: number;
  snapshotLimit: number | null;
  automaticSnapshotLimit: number | null;
  subaccountsLimit: number;
  deprecation: Deprecation | null;
  prices: {
    location: string;
    hourly: Amount;
    monthly: Amount;
    setupFee: Amount;
  }[];
}

export interface SubaccountAccess {
  reachableExternally: boolean;
  samba: boolean;
  ssh: boolean;
  webdav: boolean;
  readonly: boolean;
}

export interface StorageBoxSubaccount {
  id: number;
  storageBoxId: number;
  name: string;
  username: string;
  server: string;
  homeDirectory: string;
  access: SubaccountAccess;
  description: string;
  createdAt: string;
}

export interface StorageBoxSnapshot {
  id: number;
  storageBoxId: number;
  name: string;
  description: string;
  sizeBytes: number;
  automatic: boolean;
  createdAt: string;
}

function toAmount(raw: { net: string; gross: string }): Amount {
  return {
    net: raw.net,
    gross: raw.gross,
    netCents: decimalToCents(raw.net),
    grossCents: decimalToCents(raw.gross),
  };
}

function toSnapshotPlan(raw: RawStorageBox["snapshot_plan"]) {
  if (!raw) return null;
  return {
    maxSnapshots: raw.max_snapshots,
    minute: raw.minute,
    hour: raw.hour,
    dayOfWeek: raw.day_of_week,
    dayOfMonth: raw.day_of_month,
  };
}

export function toStorageBox(raw: RawStorageBox): StorageBox {
  return {
    id: raw.id,
    name: raw.name,
    status: raw.status,
    type: {
      name: raw.storage_box_type.name,
      sizeBytes: raw.storage_box_type.size,
      deprecation: toDeprecation(raw.storage_box_type.deprecation),
    },
    location: raw.location.name,
    username: raw.username,
    server: raw.server,
    access: {
      reachableExternally: raw.access_settings.reachable_externally,
      samba: raw.access_settings.samba_enabled,
      ssh: raw.access_settings.ssh_enabled,
      webdav: raw.access_settings.webdav_enabled,
      zfs: raw.access_settings.zfs_enabled,
    },
    snapshotPlan: toSnapshotPlan(raw.snapshot_plan),
    usage: {
      totalBytes: raw.stats.size,
      dataBytes: raw.stats.size_data,
      snapshotBytes: raw.stats.size_snapshots,
    },
    labels: raw.labels,
    protection: raw.protection,
    createdAt: raw.created,
  };
}

export function toStorageBoxType(raw: RawStorageBoxType): StorageBoxType {
  return {
    name: raw.name,
    description: raw.description,
    sizeBytes: raw.size,
    snapshotLimit: raw.snapshot_limit,
    automaticSnapshotLimit: raw.automatic_snapshot_limit,
    subaccountsLimit: raw.subaccounts_limit,
    deprecation: toDeprecation(raw.deprecation),
    prices: raw.prices.map((price) => ({
      location: price.location,
      hourly: toAmount(price.price_hourly),
      monthly: toAmount(price.price_monthly),
      setupFee: toAmount(price.setup_fee),
    })),
  };
}

function toSubaccount(raw: RawSubaccount): StorageBoxSubaccount {
  return {
    id: raw.id,
    storageBoxId: raw.storage_box,
    name: raw.name,
    username: raw.username,
    server: raw.server,
    homeDirectory: raw.home_directory,
    access: {
      reachableExternally: raw.access_settings.reachable_externally,
      samba: raw.access_settings.samba_enabled,
      ssh: raw.access_settings.ssh_enabled,
      webdav: raw.access_settings.webdav_enabled,
      readonly: raw.access_settings.readonly,
    },
    description: raw.description,
    createdAt: raw.created,
  };
}

function toSnapshot(raw: RawSnapshot): StorageBoxSnapshot {
  return {
    id: raw.id,
    storageBoxId: raw.storage_box,
    name: raw.name,
    description: raw.description,
    sizeBytes: raw.stats.size,
    automatic: raw.is_automatic,
    createdAt: raw.created,
  };
}

function toStorageBoxAction(raw: RawAction): Action {
  return {
    id: raw.id,
    command: raw.command,
    status: raw.status,
    progress: raw.progress,
    startedAt: raw.started,
    finishedAt: raw.finished,
    resources: raw.resources.map(({ id, type }) => ({ id, type })),
    error: raw.error
      ? { code: raw.error.code, message: raw.error.message }
      : null,
  };
}

// Storage Boxes live on the Hetzner API (api.hetzner.com), not the Cloud API.
export function listStorageBoxes(
  client: StorageBoxClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/storage_boxes", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.storage_boxes.map(toStorageBox),
  );
}

export function getStorageBox(client: StorageBoxClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/storage_boxes/{id}", { path: { id } });
    return toStorageBox(body.storage_box);
  });
}

// The types carry their own prices. The Cloud /pricing list has no Storage Boxes.
export function listStorageBoxTypes(client: StorageBoxClient) {
  return fetchAllPages(
    (page) => client.get("/storage_box_types", { query: page }),
    (body) => body.storage_box_types.map(toStorageBoxType),
  );
}

// Storage Box actions have their own endpoint on the Hetzner API. Batched like Cloud actions.
export async function getStorageBoxActions(
  client: StorageBoxClient,
  ids: number[],
) {
  const unique = [...new Set(ids)];
  const actions: Action[] = [];
  for (let start = 0; start < unique.length; start += ACTION_BATCH_SIZE) {
    const body = await client.get("/storage_boxes/actions", {
      query: { id: unique.slice(start, start + ACTION_BATCH_SIZE) },
    });
    actions.push(...body.actions.map(toStorageBoxAction));
  }
  return actions;
}

export async function waitForStorageBoxAction(
  client: StorageBoxClient,
  id: number,
  options: { clock?: Clock; signal?: AbortSignal } = {},
) {
  const clock = options.clock ?? systemClock;
  let delayMs = 1000;
  for (;;) {
    options.signal?.throwIfAborted();
    const [action] = await getStorageBoxActions(client, [id]);
    if (!action)
      throw new Error(`Hetzner Storage Box action ${id} was not found`);
    if (action.status !== "running") return action;
    await clock.sleep(delayMs, options.signal);
    delayMs = Math.min(delayMs * 2, 10_000);
  }
}

export interface CreateStorageBoxInput {
  name: string;
  type: string;
  location: string;
  password: string;
  access: StorageBoxAccess;
  labels?: Record<string, string>;
}

function accessBody(access: Partial<StorageBoxAccess>) {
  return {
    reachable_externally: access.reachableExternally,
    samba_enabled: access.samba,
    ssh_enabled: access.ssh,
    webdav_enabled: access.webdav,
    zfs_enabled: access.zfs,
  };
}

export async function createStorageBox(
  client: StorageBoxClient,
  input: CreateStorageBoxInput,
) {
  const body = await client.post("/storage_boxes", {
    body: {
      name: input.name,
      location: input.location,
      storage_box_type: input.type,
      password: input.password,
      labels: input.labels,
      access_settings: accessBody(input.access),
    },
  });
  return {
    storageBox: toStorageBox(body.storage_box),
    action: toStorageBoxAction(body.action),
  };
}

export async function deleteStorageBox(client: StorageBoxClient, id: number) {
  const body = await client.delete("/storage_boxes/{id}", { path: { id } });
  return toStorageBoxAction(body.action);
}

export async function changeStorageBoxType(
  client: StorageBoxClient,
  id: number,
  type: string,
) {
  const body = await client.post("/storage_boxes/{id}/actions/change_type", {
    path: { id },
    body: { storage_box_type: type },
  });
  return toStorageBoxAction(body.action);
}

export async function resetStorageBoxPassword(
  client: StorageBoxClient,
  id: number,
  password: string,
) {
  const body = await client.post("/storage_boxes/{id}/actions/reset_password", {
    path: { id },
    body: { password },
  });
  return toStorageBoxAction(body.action);
}

export async function updateStorageBoxAccess(
  client: StorageBoxClient,
  id: number,
  access: Partial<StorageBoxAccess>,
) {
  const body = await client.post(
    "/storage_boxes/{id}/actions/update_access_settings",
    { path: { id }, body: accessBody(access) },
  );
  return toStorageBoxAction(body.action);
}

export async function enableSnapshotPlan(
  client: StorageBoxClient,
  id: number,
  plan: SnapshotPlan,
) {
  const body = await client.post(
    "/storage_boxes/{id}/actions/enable_snapshot_plan",
    {
      path: { id },
      body: {
        max_snapshots: plan.maxSnapshots,
        minute: plan.minute,
        hour: plan.hour,
        day_of_week: plan.dayOfWeek,
        day_of_month: plan.dayOfMonth,
      },
    },
  );
  return toStorageBoxAction(body.action);
}

export async function disableSnapshotPlan(
  client: StorageBoxClient,
  id: number,
) {
  const body = await client.post(
    "/storage_boxes/{id}/actions/disable_snapshot_plan",
    { path: { id } },
  );
  return toStorageBoxAction(body.action);
}

export async function listSubaccounts(client: StorageBoxClient, id: number) {
  const body = await client.get("/storage_boxes/{id}/subaccounts", {
    path: { id },
  });
  return body.subaccounts.map(toSubaccount);
}

export async function createSubaccount(
  client: StorageBoxClient,
  id: number,
  input: {
    name?: string;
    homeDirectory: string;
    password: string;
    access: SubaccountAccess;
    description?: string;
    labels?: Record<string, string>;
  },
) {
  const body = await client.post("/storage_boxes/{id}/subaccounts", {
    path: { id },
    body: {
      name: input.name,
      home_directory: input.homeDirectory,
      password: input.password,
      description: input.description,
      labels: input.labels,
      access_settings: {
        reachable_externally: input.access.reachableExternally,
        samba_enabled: input.access.samba,
        ssh_enabled: input.access.ssh,
        webdav_enabled: input.access.webdav,
        readonly: input.access.readonly,
      },
    },
  });
  return {
    subaccountId: body.subaccount.id,
    action: toStorageBoxAction(body.action),
  };
}

export function getSubaccount(
  client: StorageBoxClient,
  id: number,
  subaccountId: number,
) {
  return catchNotFound(async () => {
    const body = await client.get(
      "/storage_boxes/{id}/subaccounts/{subaccount_id}",
      { path: { id, subaccount_id: subaccountId } },
    );
    return toSubaccount(body.subaccount);
  });
}

export async function resetSubaccountPassword(
  client: StorageBoxClient,
  id: number,
  subaccountId: number,
  password: string,
) {
  const body = await client.post(
    "/storage_boxes/{id}/subaccounts/{subaccount_id}/actions/reset_subaccount_password",
    { path: { id, subaccount_id: subaccountId }, body: { password } },
  );
  return toStorageBoxAction(body.action);
}

export async function deleteSubaccount(
  client: StorageBoxClient,
  id: number,
  subaccountId: number,
) {
  const body = await client.delete(
    "/storage_boxes/{id}/subaccounts/{subaccount_id}",
    { path: { id, subaccount_id: subaccountId } },
  );
  return toStorageBoxAction(body.action);
}

export async function listSnapshots(client: StorageBoxClient, id: number) {
  const body = await client.get("/storage_boxes/{id}/snapshots", {
    path: { id },
  });
  return body.snapshots.map(toSnapshot);
}

export async function createSnapshot(
  client: StorageBoxClient,
  id: number,
  input: { description?: string; labels?: Record<string, string> },
) {
  const body = await client.post("/storage_boxes/{id}/snapshots", {
    path: { id },
    body: { description: input.description, labels: input.labels },
  });
  return {
    snapshotId: body.snapshot.id,
    action: toStorageBoxAction(body.action),
  };
}

export async function deleteSnapshot(
  client: StorageBoxClient,
  id: number,
  snapshotId: number,
) {
  const body = await client.delete(
    "/storage_boxes/{id}/snapshots/{snapshot_id}",
    { path: { id, snapshot_id: snapshotId } },
  );
  return toStorageBoxAction(body.action);
}
