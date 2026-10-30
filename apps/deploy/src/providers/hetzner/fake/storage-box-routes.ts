import type {
  Reply,
  Route,
  RouteContext,
} from "~/providers/hetzner/fake/fake-http";
import type {
  FakeEngine,
  RawStorageBox,
} from "~/providers/hetzner/fake/fake-state";
import { z } from "zod/v4";
import { findFakeLocation } from "~/providers/hetzner/fake/catalog";
import {
  fail,
  invalidInput,
  notFound,
  numericParam,
  ok,
  paginate,
} from "~/providers/hetzner/fake/fake-http";

// Storage Box API routes (api.hetzner.com). Their paths do not overlap with the Cloud API.

type RawType = RawStorageBox["storage_box_type"];

const VAT = 0.19;
const TB = 1024 ** 4;
const BOX_LOCATIONS = ["fsn1", "hel1"];

// Plausible test prices, not real Hetzner prices.
const TYPE_SPECS = [
  { id: 1, name: "bx11", sizeTb: 1, monthlyNet: 3.2, subaccounts: 100 },
  { id: 2, name: "bx21", sizeTb: 5, monthlyNet: 10.9, subaccounts: 100 },
  { id: 3, name: "bx31", sizeTb: 10, monthlyNet: 20.8, subaccounts: 100 },
  { id: 4, name: "bx41", sizeTb: 20, monthlyNet: 40.6, subaccounts: 100 },
];

function amount(net: number) {
  return {
    net: `${net.toFixed(4)}000000`,
    gross: `${(net * (1 + VAT)).toFixed(4)}000000`,
  };
}

export const FAKE_STORAGE_BOX_TYPES: RawType[] = TYPE_SPECS.map((spec) => ({
  id: spec.id,
  name: spec.name,
  description: spec.name.toUpperCase(),
  snapshot_limit: 10,
  automatic_snapshot_limit: 10,
  subaccounts_limit: spec.subaccounts,
  size: spec.sizeTb * TB,
  prices: BOX_LOCATIONS.map((location) => ({
    location,
    price_hourly: amount(Math.round((spec.monthlyNet / 730) * 10_000) / 10_000),
    price_monthly: amount(spec.monthlyNet),
    setup_fee: amount(0),
  })),
  deprecation: null,
}));

const access = z.object({
  reachable_externally: z.boolean().optional(),
  samba_enabled: z.boolean().optional(),
  ssh_enabled: z.boolean().optional(),
  webdav_enabled: z.boolean().optional(),
  zfs_enabled: z.boolean().optional(),
});

// Hetzner's documented rule: 12 to 128 characters with upper and lower case letters, digits and special characters.
const password = z
  .string()
  .min(12)
  .max(128)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/\d/)
  .regex(/[^a-zA-Z\d]/);

const createBody = z.object({
  name: z.string().min(1),
  location: z.string(),
  storage_box_type: z.string(),
  password,
  labels: z.record(z.string(), z.string()).optional(),
  access_settings: access.optional(),
});

function findBox(context: RouteContext) {
  const id = numericParam(context, "id");
  return (
    context.engine.state.storageBoxes.find((entry) => entry.id === id) ?? null
  );
}

function boxAction(engine: FakeEngine, box: RawStorageBox, command: string) {
  return engine.startAction(command, [{ id: box.id, type: "storage_box" }]);
}

function withBox(
  handle: (
    context: RouteContext,
    box: RawStorageBox,
    engine: FakeEngine,
  ) => Reply,
) {
  return (context: RouteContext) => {
    const box = findBox(context);
    if (!box) return notFound("storage_box");
    return handle(context, box, context.engine);
  };
}

function createStorageBox(context: RouteContext): Reply {
  const { engine } = context;
  const parsed = createBody.safeParse(context.body);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return invalidInput(
      typeof field === "string" ? field : "body",
      field === "password" ? "password is too weak" : parsed.error.message,
    );
  }
  const input = parsed.data;
  const type = FAKE_STORAGE_BOX_TYPES.find(
    (entry) => entry.name === input.storage_box_type,
  );
  if (!type) return invalidInput("storage_box_type", "unknown type");
  const location = findFakeLocation(input.location);
  if (
    !location ||
    !type.prices.some((price) => price.location === location.name)
  ) {
    return invalidInput("location", "storage box type is not available here");
  }
  const id = engine.nextId();
  const settings = input.access_settings ?? {};
  const box: RawStorageBox = {
    id,
    name: input.name,
    storage_box_type: type,
    location,
    access_settings: {
      reachable_externally: settings.reachable_externally ?? false,
      samba_enabled: settings.samba_enabled ?? false,
      ssh_enabled: settings.ssh_enabled ?? false,
      webdav_enabled: settings.webdav_enabled ?? false,
      zfs_enabled: settings.zfs_enabled ?? false,
    },
    snapshot_plan: null,
    protection: { delete: false },
    labels: input.labels ?? {},
    status: "initializing",
    username: `u${id}`,
    server: `u${id}.your-storagebox.de`,
    system: `${location.name.toUpperCase()}-BX1`,
    stats: { size: 0, size_data: 0, size_snapshots: 0 },
    created: engine.isoNow(),
  };
  engine.state.storageBoxes.push(box);
  const action = engine.startAction(
    "create",
    [{ id, type: "storage_box" }],
    () => {
      box.status = "active";
      // Some data, so the usage bar has something to show in the dev console.
      box.stats = {
        size: Math.round(type.size * 0.02),
        size_data: Math.round(type.size * 0.02),
        size_snapshots: 0,
      };
    },
  );
  return ok({ storage_box: structuredClone(box), action }, 201);
}

const snapshotPlanBody = z.object({
  max_snapshots: z.number().int().min(1),
  minute: z.number().int().min(0).max(59),
  hour: z.number().int().min(0).max(23),
  day_of_week: z.number().int().min(1).max(7).nullable().optional(),
  day_of_month: z.number().int().min(1).max(31).nullable().optional(),
});

const subaccountBody = z.object({
  home_directory: z.string().min(1),
  password,
  name: z.string().optional(),
  description: z.string().optional(),
  labels: z.record(z.string(), z.string()).optional(),
  access_settings: z
    .object({
      reachable_externally: z.boolean().optional(),
      samba_enabled: z.boolean().optional(),
      ssh_enabled: z.boolean().optional(),
      webdav_enabled: z.boolean().optional(),
      readonly: z.boolean().optional(),
    })
    .optional(),
});

export const storageBoxRoutes: Route[] = [
  {
    method: "GET",
    path: "/storage_box_types",
    handle: ({ query }) =>
      paginate("storage_box_types", FAKE_STORAGE_BOX_TYPES, query),
  },
  {
    method: "GET",
    path: "/storage_boxes/actions",
    handle: ({ engine, query }) => {
      const ids = query.getAll("id").map(Number);
      return paginate("actions", engine.findActions(ids), query);
    },
  },
  { method: "POST", path: "/storage_boxes", handle: createStorageBox },
  {
    method: "DELETE",
    path: "/storage_boxes/{id}",
    handle: withBox((_context, box, engine) => {
      const { state } = engine;
      state.storageBoxes = state.storageBoxes.filter((entry) => entry !== box);
      state.storageBoxSubaccounts = state.storageBoxSubaccounts.filter(
        (entry) => entry.storage_box !== box.id,
      );
      state.storageBoxSnapshots = state.storageBoxSnapshots.filter(
        (entry) => entry.storage_box !== box.id,
      );
      return ok({ action: boxAction(engine, box, "delete") }, 201);
    }),
  },
  {
    method: "POST",
    path: "/storage_boxes/{id}/actions/change_type",
    handle: withBox((context, box, engine) => {
      const parsed = z
        .object({ storage_box_type: z.string() })
        .safeParse(context.body);
      const type = FAKE_STORAGE_BOX_TYPES.find(
        (entry) => entry.name === parsed.data?.storage_box_type,
      );
      if (!type) return invalidInput("storage_box_type", "unknown type");
      if (box.stats.size > type.size) {
        return invalidInput(
          "storage_box_type",
          "used space exceeds the new size",
        );
      }
      const action = engine.startAction(
        "change_type",
        [{ id: box.id, type: "storage_box" }],
        () => {
          box.storage_box_type = type;
        },
      );
      return ok({ action }, 201);
    }),
  },
  {
    method: "POST",
    path: "/storage_boxes/{id}/actions/reset_password",
    handle: withBox((context, box, engine) => {
      if (!z.object({ password }).safeParse(context.body).success) {
        return invalidInput("password", "password is too weak");
      }
      return ok({ action: boxAction(engine, box, "reset_password") }, 201);
    }),
  },
  {
    method: "POST",
    path: "/storage_boxes/{id}/actions/update_access_settings",
    handle: withBox((context, box, engine) => {
      const parsed = access.safeParse(context.body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const next = parsed.data;
      const current = box.access_settings;
      box.access_settings = {
        reachable_externally:
          next.reachable_externally ?? current.reachable_externally,
        samba_enabled: next.samba_enabled ?? current.samba_enabled,
        ssh_enabled: next.ssh_enabled ?? current.ssh_enabled,
        webdav_enabled: next.webdav_enabled ?? current.webdav_enabled,
        zfs_enabled: next.zfs_enabled ?? current.zfs_enabled,
      };
      return ok(
        { action: boxAction(engine, box, "update_access_settings") },
        201,
      );
    }),
  },
  {
    method: "POST",
    path: "/storage_boxes/{id}/actions/enable_snapshot_plan",
    handle: withBox((context, box, engine) => {
      const parsed = snapshotPlanBody.safeParse(context.body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      box.snapshot_plan = {
        max_snapshots: parsed.data.max_snapshots,
        minute: parsed.data.minute,
        hour: parsed.data.hour,
        day_of_week: parsed.data.day_of_week ?? null,
        day_of_month: parsed.data.day_of_month ?? null,
      };
      return ok(
        { action: boxAction(engine, box, "enable_snapshot_plan") },
        201,
      );
    }),
  },
  {
    method: "POST",
    path: "/storage_boxes/{id}/actions/disable_snapshot_plan",
    handle: withBox((_context, box, engine) => {
      box.snapshot_plan = null;
      return ok(
        { action: boxAction(engine, box, "disable_snapshot_plan") },
        201,
      );
    }),
  },
  {
    method: "GET",
    path: "/storage_boxes/{id}/subaccounts",
    handle: withBox((_context, box, engine) =>
      ok({
        subaccounts: structuredClone(
          engine.state.storageBoxSubaccounts.filter(
            (entry) => entry.storage_box === box.id,
          ),
        ),
      }),
    ),
  },
  {
    method: "POST",
    path: "/storage_boxes/{id}/subaccounts",
    handle: withBox((context, box, engine) => {
      const parsed = subaccountBody.safeParse(context.body);
      if (!parsed.success) {
        return invalidInput("body", "invalid subaccount or weak password");
      }
      const input = parsed.data;
      const settings = input.access_settings ?? {};
      const siblings = engine.state.storageBoxSubaccounts.filter(
        (entry) => entry.storage_box === box.id,
      );
      if (siblings.length >= box.storage_box_type.subaccounts_limit) {
        return fail(422, "resource_limit_exceeded", "subaccount limit reached");
      }
      // Hetzner numbers sub-accounts per box and does not reuse a deleted one's number.
      const count =
        Math.max(
          0,
          ...siblings.map((entry) =>
            Number(entry.username.split("-sub").at(-1) ?? 0),
          ),
        ) + 1;
      const id = engine.nextId();
      engine.state.storageBoxSubaccountPasswords[id] = input.password;
      engine.state.storageBoxSubaccounts.push({
        storage_box: box.id,
        id,
        name: input.name ?? `${box.username ?? "u"}-sub${count}`,
        home_directory: input.home_directory,
        access_settings: {
          reachable_externally: settings.reachable_externally ?? false,
          samba_enabled: settings.samba_enabled ?? false,
          ssh_enabled: settings.ssh_enabled ?? false,
          webdav_enabled: settings.webdav_enabled ?? false,
          readonly: settings.readonly ?? false,
        },
        description: input.description ?? "",
        labels: input.labels ?? {},
        username: `${box.username ?? "u"}-sub${count}`,
        server: `${box.username ?? "u"}-sub${count}.your-storagebox.de`,
        created: engine.isoNow(),
      });
      const action = engine.startAction("create_subaccount", [
        { id: box.id, type: "storage_box" },
      ]);
      return ok({ subaccount: { id, storage_box: box.id }, action }, 201);
    }),
  },
  {
    method: "GET",
    path: "/storage_boxes/{id}/subaccounts/{subaccount_id}",
    handle: withBox((context, box, engine) => {
      const subaccountId = numericParam(context, "subaccount_id");
      const found = engine.state.storageBoxSubaccounts.find(
        (entry) => entry.id === subaccountId && entry.storage_box === box.id,
      );
      if (!found) return notFound("subaccount");
      return ok({ subaccount: structuredClone(found) });
    }),
  },
  {
    method: "POST",
    path: "/storage_boxes/{id}/subaccounts/{subaccount_id}/actions/reset_subaccount_password",
    handle: withBox((context, box, engine) => {
      const subaccountId = numericParam(context, "subaccount_id");
      if (
        !engine.state.storageBoxSubaccounts.some(
          (entry) => entry.id === subaccountId && entry.storage_box === box.id,
        )
      ) {
        return notFound("subaccount");
      }
      const parsed = z.object({ password }).safeParse(context.body);
      if (!parsed.success) {
        return invalidInput("password", "password is too weak");
      }
      if (subaccountId !== null) {
        engine.state.storageBoxSubaccountPasswords[subaccountId] =
          parsed.data.password;
      }
      return ok(
        { action: boxAction(engine, box, "reset_subaccount_password") },
        201,
      );
    }),
  },
  {
    method: "DELETE",
    path: "/storage_boxes/{id}/subaccounts/{subaccount_id}",
    handle: withBox((context, box, engine) => {
      const subaccountId = numericParam(context, "subaccount_id");
      const { state } = engine;
      if (
        !state.storageBoxSubaccounts.some((entry) => entry.id === subaccountId)
      ) {
        return notFound("subaccount");
      }
      state.storageBoxSubaccounts = state.storageBoxSubaccounts.filter(
        (entry) => entry.id !== subaccountId,
      );
      if (subaccountId !== null) {
        delete state.storageBoxSubaccountPasswords[subaccountId];
      }
      return ok({ action: boxAction(engine, box, "delete_subaccount") }, 201);
    }),
  },
  {
    method: "GET",
    path: "/storage_boxes/{id}/snapshots",
    handle: withBox((_context, box, engine) =>
      ok({
        snapshots: structuredClone(
          engine.state.storageBoxSnapshots.filter(
            (entry) => entry.storage_box === box.id,
          ),
        ),
      }),
    ),
  },
  {
    method: "POST",
    path: "/storage_boxes/{id}/snapshots",
    handle: withBox((context, box, engine) => {
      const parsed = z
        .object({
          description: z.string().optional(),
          labels: z.record(z.string(), z.string()).optional(),
        })
        .safeParse(context.body ?? {});
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const limit = box.storage_box_type.snapshot_limit ?? 0;
      const manual = engine.state.storageBoxSnapshots.filter(
        (entry) => entry.storage_box === box.id && !entry.is_automatic,
      );
      if (manual.length >= limit) {
        return fail(422, "resource_limit_exceeded", "snapshot limit reached");
      }
      const id = engine.nextId();
      const created = engine.isoNow();
      engine.state.storageBoxSnapshots.push({
        storage_box: box.id,
        id,
        name: created.slice(0, 19).replaceAll(":", "-"),
        description: parsed.data.description ?? "",
        labels: parsed.data.labels ?? {},
        stats: {
          size: box.stats.size_data,
          size_filesystem: box.stats.size_data,
        },
        is_automatic: false,
        created,
      });
      const action = engine.startAction("create_snapshot", [
        { id: box.id, type: "storage_box" },
      ]);
      return ok({ snapshot: { id, storage_box: box.id }, action }, 201);
    }),
  },
  {
    method: "DELETE",
    path: "/storage_boxes/{id}/snapshots/{snapshot_id}",
    handle: withBox((context, box, engine) => {
      const snapshotId = numericParam(context, "snapshot_id");
      const { state } = engine;
      if (!state.storageBoxSnapshots.some((entry) => entry.id === snapshotId)) {
        return notFound("snapshot");
      }
      state.storageBoxSnapshots = state.storageBoxSnapshots.filter(
        (entry) => entry.id !== snapshotId,
      );
      return ok({ action: boxAction(engine, box, "delete_snapshot") }, 201);
    }),
  },
];
