import type { z } from "zod/v4";
import type { StorageBoxTypeCache } from "~/features/billing/server/pricing-cache";
import type {
  CloudDeps,
  CloudResourceRow,
} from "~/features/cloud-resources/server/service";
import type { Actor, PlanCost } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import type { Action } from "~/providers/hetzner/actions";
import type { StorageBoxProvider } from "~/providers/hetzner/capabilities";
import type { Clock } from "~/providers/hetzner/clock";
import { TRPCError } from "@trpc/server";
import { formatCents } from "~/features/billing/format-money";
import {
  callHetzner,
  defaultCloudDeps,
  explainHetznerError,
  listResources,
  markGone,
  recordResource,
  requireWorkspaceCloud,
} from "~/features/cloud-resources/server/service";
import { LOCATIONS } from "~/features/locations/locations";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { generateStorageBoxPassword } from "~/features/storage-boxes/server/password";
import {
  changeStorageBoxUsage,
  closeStorageBoxUsage,
  dropSecrets,
  getOwnedStorageBox,
  listStorageBoxTypes,
  openStorageBoxUsage,
  quoteStorageBox,
  readContents,
  storageBoxProviderFor,
  storeSecret,
  syncStorageBox,
  usageRef,
} from "~/features/storage-boxes/server/service";
import {
  ACCESS_KEYS,
  ACCESS_LABELS,
  changeStorageBoxTypeInput,
  createSnapshotInput,
  createStorageBoxInput,
  createSubaccountInput,
  enableSnapshotPlanInput,
  formatBytes,
  snapshotInput,
  storageBoxInput,
  subaccountInput,
  updateAccessInput,
} from "~/features/storage-boxes/storage-boxes";
import { hasHetznerCode } from "~/providers/hetzner/errors";

type StorageBoxRow = CloudResourceRow<"storage_box">;

// Tests pass a Storage Box type cache and a clock backed by the fake Hetzner.
export type StorageBoxDeps = CloudDeps & {
  clock?: Clock;
  storageBoxTypes?: StorageBoxTypeCache;
};

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

function cityOf(location: string) {
  const entry = LOCATIONS.find((item) => item.code === location);
  return entry ? `${entry.city} (${entry.code})` : location;
}

function toPlanCost(
  quote: Awaited<ReturnType<typeof quoteStorageBox>>,
): PlanCost {
  return {
    lines: quote.lines.map((line) => ({
      label: line.label,
      monthlyCents: line.monthlyCents,
    })),
    monthlyCents: quote.monthlyCents,
  };
}

function subjectOf(row: { id: string; name: string } | null, name?: string) {
  return {
    type: "storage_box" as const,
    id: row?.id ?? null,
    label: name ?? row?.name ?? "",
  };
}

// Generated passwords belong to a person. A system actor has nobody to reveal them to.
function ownerOf(actor: Actor) {
  if (actor.type === "system") {
    throw refuse("Only a person can create Storage Box passwords.");
  }
  return actor.userId;
}

function accessLine(
  access: Partial<Record<(typeof ACCESS_KEYS)[number], boolean>>,
) {
  const on = ACCESS_KEYS.filter((key) => access[key]).map(
    (key) => ACCESS_LABELS[key],
  );
  return on.length > 0 ? on.join(", ") : "no access method";
}

async function assertNewName(db: DbOrTx, workspaceId: string, name: string) {
  const rows = await listResources(db, workspaceId, "storage_box");
  if (rows.some((row) => row.name === name)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `A Storage Box named "${name}" already exists. Choose another name.`,
    });
  }
}

export function createStorageBoxOperations(
  deps: StorageBoxDeps = defaultCloudDeps,
) {
  // The type must be on sale in the location. Returns its size for the plan.
  async function checkType(type: string, location: string) {
    const types = await listStorageBoxTypes(deps.storageBoxTypes);
    const entry = types.find((item) => item.name === type);
    if (!entry || entry.deprecated) {
      throw refuse(
        `Storage Box type ${type.toUpperCase()} is not on sale. Pick another type.`,
      );
    }
    if (!entry.prices.some((price) => price.location === location)) {
      const where = entry.prices.map((price) => price.location).join(", ");
      throw refuse(
        where
          ? `${type.toUpperCase()} is not sold in ${cityOf(location)}. Pick one of these locations: ${where}.`
          : `${type.toUpperCase()} is not sold in ${cityOf(location)}. Pick another location.`,
      );
    }
    return entry;
  }

  // Storage Box actions take seconds. They are not tracked: the action poller reads Cloud actions only.
  async function finish(provider: StorageBoxProvider, actions: Action[]) {
    for (const action of actions) {
      const done = await provider.waitForStorageBoxAction(action.id, {
        clock: deps.clock,
      });
      if (done.status === "error") {
        throw new TRPCError({
          code: "UNPROCESSABLE_CONTENT",
          message: `The change failed in the cloud: ${done.error?.message ?? done.command}. Try again.`,
        });
      }
    }
  }

  async function withBox(
    db: DbOrTx,
    workspaceId: string,
    storageBoxId: string,
  ) {
    const row = await getOwnedStorageBox(db, workspaceId, storageBoxId);
    const provider = await storageBoxProviderFor(db, row, deps);
    return { row, provider };
  }

  const create = defineOperation({
    name: "storage_box.create",
    description:
      "Creates a Storage Box: network storage reachable over SSH/SFTP, rsync, Samba or WebDAV. Soroi Deploy generates the password and shows it once to the person in Soroi Deploy. Paid monthly.",
    input: createStorageBoxInput,
    plan: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, input.name);
      const type = await checkType(input.type, input.location);
      const quote = await quoteStorageBox(input, deps.storageBoxTypes);
      return {
        summary: `Create Storage Box "${input.name}"`,
        effects: [
          `Create ${input.type.toUpperCase()} Storage Box "${input.name}" with ${formatBytes(type.sizeBytes)} in ${cityOf(input.location)}`,
          `Allow ${accessLine(input.access)}`,
          "Soroi Deploy generates a password and shows it to you once",
          "It is billed every month until you delete it",
        ],
        destructive: false,
        paid: true,
        cost: toPlanCost(quote),
        subject: subjectOf(null, input.name),
      };
    },
    execute: async ({ db, workspace, actor }, input) => {
      const userId = ownerOf(actor);
      await assertNewName(db, workspace.id, input.name);
      await checkType(input.type, input.location);
      const quote = await quoteStorageBox(input, deps.storageBoxTypes);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const password = generateStorageBoxPassword();
      const created = await callHetzner(
        "Soroi Deploy could not create the Storage Box.",
        () =>
          cloud.storageBox.createStorageBox({
            name: cloud.toHetznerName(input.name),
            type: input.type,
            location: input.location,
            password,
            access: input.access,
            labels: cloud.labels,
          }),
      );
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "storage_box",
        data: created.storageBox,
        name: input.name,
      });
      await openStorageBoxUsage(db, {
        workspaceId: workspace.id,
        resourceRef: usageRef(cloud.projectId, created.storageBox.id),
        quote,
      });
      const secretId = await storeSecret(db, {
        workspaceId: workspace.id,
        userId,
        resourceId: row.id,
        subaccountId: null,
        username: created.storageBox.username,
        password,
      });
      // Creation takes a while. The box shows "initializing" until a refresh or the mirror sync sees it ready.
      return { id: row.id, name: row.name, secretId };
    },
  });

  const remove = defineOperation({
    name: "storage_box.delete",
    description:
      "Deletes a Storage Box with all its files, snapshots and sub-accounts. This cannot be undone. Billing stops.",
    input: storageBoxInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedStorageBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const contents = await readContents(db, row.id);
      return {
        summary: `Delete Storage Box "${row.name}"`,
        effects: [
          `Delete Storage Box "${row.name}" and the ${formatBytes(row.data.usage.totalBytes)} of files and snapshots on it. They cannot be restored`,
          `Delete its ${contents.subaccounts.length} sub-accounts and ${contents.snapshots.length} snapshots`,
          "Billing for the Storage Box stops",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const { row, provider } = await withBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      try {
        await provider.deleteStorageBox(Number(row.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) {
          throw explainHetznerError(
            error,
            "Soroi Deploy could not delete the Storage Box.",
          );
        }
      }
      await markGone(db, row.id);
      await closeStorageBoxUsage(
        db,
        workspace.id,
        usageRef(row.hetznerProjectId, row.hetznerId),
      );
      await dropSecrets(db, row.id);
      return { id: row.id, name: row.name };
    },
  });

  async function checkChangeType(
    db: DbOrTx,
    workspaceId: string,
    input: z.infer<typeof changeStorageBoxTypeInput>,
  ) {
    const row = await getOwnedStorageBox(db, workspaceId, input.storageBoxId);
    if (row.data.type.name === input.type) {
      throw refuse(`"${row.name}" is already ${input.type.toUpperCase()}.`);
    }
    const type = await checkType(input.type, row.data.location);
    if (row.data.usage.totalBytes > type.sizeBytes) {
      throw refuse(
        `"${row.name}" uses ${formatBytes(row.data.usage.totalBytes)}. ${input.type.toUpperCase()} holds ${formatBytes(type.sizeBytes)}. Delete files or snapshots first.`,
      );
    }
    return { row, type };
  }

  const changeType = defineOperation({
    name: "storage_box.change_type",
    description:
      "Changes a Storage Box to a larger or smaller type, e.g. bx11 to bx21. Files stay. A smaller type needs the used space to fit. Billing changes to the new price.",
    input: changeStorageBoxTypeInput,
    plan: async ({ db, workspace }, input) => {
      const { row, type } = await checkChangeType(db, workspace.id, input);
      const [before, after] = await Promise.all([
        quoteStorageBox(
          { type: row.data.type.name, location: row.data.location },
          deps.storageBoxTypes,
        ),
        quoteStorageBox(
          { type: input.type, location: row.data.location },
          deps.storageBoxTypes,
        ),
      ]);
      return {
        summary: `Change "${row.name}" to ${input.type.toUpperCase()}`,
        effects: [
          `Change Storage Box "${row.name}" from ${row.data.type.name.toUpperCase()} (${formatBytes(row.data.type.sizeBytes)}) to ${input.type.toUpperCase()} (${formatBytes(type.sizeBytes)})`,
          `The monthly price changes from ${formatCents(before.monthlyCents)} to ${formatCents(after.monthlyCents)}, excl. VAT`,
        ],
        destructive: false,
        paid: true,
        cost: toPlanCost(after),
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const { row } = await checkChangeType(db, workspace.id, input);
      const quote = await quoteStorageBox(
        { type: input.type, location: row.data.location },
        deps.storageBoxTypes,
      );
      const provider = await storageBoxProviderFor(db, row, deps);
      await callHetzner("Soroi Deploy could not change the type.", () =>
        provider.changeStorageBoxType(Number(row.hetznerId), input.type),
      );
      await changeStorageBoxUsage(db, {
        workspaceId: workspace.id,
        resourceRef: usageRef(row.hetznerProjectId, row.hetznerId),
        quote,
      });
      // The resize can take a while. The mirror shows the new type once it is done.
      return { id: row.id, type: input.type };
    },
  });

  const resetPassword = defineOperation({
    name: "storage_box.reset_password",
    description:
      "Sets a new generated password for a Storage Box's main account. The old password stops working. The person sees the new one once in Soroi Deploy.",
    input: storageBoxInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedStorageBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      return {
        summary: `Reset the password of "${row.name}"`,
        effects: [
          `Set a new password for ${row.data.username ?? "the main account"} of Storage Box "${row.name}"`,
          "The old password stops working. Update every client that uses it",
          "Soroi Deploy shows the new password to you once",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace, actor }, input) => {
      const userId = ownerOf(actor);
      const { row, provider } = await withBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const password = generateStorageBoxPassword();
      const action = await callHetzner(
        "Soroi Deploy could not reset the password.",
        () => provider.resetStorageBoxPassword(Number(row.hetznerId), password),
      );
      await finish(provider, [action]);
      const secretId = await storeSecret(db, {
        workspaceId: workspace.id,
        userId,
        resourceId: row.id,
        subaccountId: null,
        username: row.data.username,
        password,
      });
      return { id: row.id, secretId };
    },
  });

  const updateAccess = defineOperation({
    name: "storage_box.update_access_settings",
    description:
      "Turns access methods of a Storage Box on or off: ssh, samba, webdav, zfs and reachableExternally (connections from outside the cloud). Leave out what stays. Free.",
    input: updateAccessInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedStorageBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const changes = ACCESS_KEYS.flatMap((key) => {
        const next = input.access[key];
        return next === undefined || next === row.data.access[key]
          ? []
          : [{ key, next }];
      });
      if (changes.length === 0) throw refuse("Nothing changes.");
      return {
        summary: `Change access to "${row.name}"`,
        effects: changes.map(
          (change) =>
            `${change.next ? "Turn on" : "Turn off"} ${ACCESS_LABELS[change.key]}`,
        ),
        // Turning a method off cuts the clients that use it.
        destructive: changes.some((change) => !change.next),
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const { row, provider } = await withBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const action = await callHetzner(
        "Soroi Deploy could not change the access settings.",
        () =>
          provider.updateStorageBoxAccess(Number(row.hetznerId), input.access),
      );
      await finish(provider, [action]);
      await syncStorageBox(db, provider, row);
      return { id: row.id };
    },
  });

  const createSubaccount = defineOperation({
    name: "storage_box.create_subaccount",
    description:
      "Creates a sub-account of a Storage Box that sees only one home folder, e.g. one per server. Soroi Deploy generates its password and shows it once in Soroi Deploy. Free.",
    input: createSubaccountInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedStorageBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      return {
        summary: `Add a sub-account to "${row.name}"`,
        effects: [
          `Create a ${input.access.readonly ? "read-only " : ""}sub-account of "${row.name}" with home folder /${input.homeDirectory}`,
          `Allow ${accessLine(input.access)}`,
          "Soroi Deploy generates a password and shows it to you once",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace, actor }, input) => {
      const userId = ownerOf(actor);
      const { row, provider } = await withBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const password = generateStorageBoxPassword();
      const created = await callHetzner(
        "Soroi Deploy could not create the sub-account.",
        () =>
          provider.createSubaccount(Number(row.hetznerId), {
            homeDirectory: input.homeDirectory,
            password,
            access: input.access,
            description: input.description,
          }),
      );
      await finish(provider, [created.action]);
      const { subaccounts } = await syncStorageBox(db, provider, row);
      const subaccount = subaccounts.find(
        (entry) => entry.id === created.subaccountId,
      );
      const secretId = await storeSecret(db, {
        workspaceId: workspace.id,
        userId,
        resourceId: row.id,
        subaccountId: String(created.subaccountId),
        username: subaccount?.username ?? null,
        password,
      });
      return {
        id: row.id,
        subaccountId: created.subaccountId,
        username: subaccount?.username ?? null,
        secretId,
      };
    },
  });

  async function findSubaccount(
    row: StorageBoxRow,
    db: DbOrTx,
    subaccountId: number,
  ) {
    const contents = await readContents(db, row.id);
    const subaccount = contents.subaccounts.find(
      (entry) => entry.id === subaccountId,
    );
    if (!subaccount) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Sub-account not found.",
      });
    }
    return subaccount;
  }

  const deleteSubaccount = defineOperation({
    name: "storage_box.delete_subaccount",
    description:
      "Deletes a sub-account of a Storage Box. Its files stay in the box. Clients that use it lose access.",
    input: subaccountInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedStorageBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const subaccount = await findSubaccount(row, db, input.subaccountId);
      return {
        summary: `Delete sub-account ${subaccount.username}`,
        effects: [
          `Delete sub-account ${subaccount.username} of "${row.name}"`,
          `The files in /${subaccount.homeDirectory} stay. Clients that log in as ${subaccount.username} lose access`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const { row, provider } = await withBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      await findSubaccount(row, db, input.subaccountId);
      const action = await callHetzner(
        "Soroi Deploy could not delete the sub-account.",
        () =>
          provider.deleteSubaccount(Number(row.hetznerId), input.subaccountId),
      );
      await finish(provider, [action]);
      await syncStorageBox(db, provider, row);
      return { id: row.id, subaccountId: input.subaccountId };
    },
  });

  const createSnapshot = defineOperation({
    name: "storage_box.create_snapshot",
    description:
      "Takes a snapshot of a Storage Box's files now. Snapshots use space in the box. Free.",
    input: createSnapshotInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedStorageBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      return {
        summary: `Snapshot "${row.name}"`,
        effects: [
          `Take a snapshot of Storage Box "${row.name}"${input.description ? ` ("${input.description}")` : ""}`,
          "Snapshots count against the box's space",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const { row, provider } = await withBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const created = await callHetzner(
        "Soroi Deploy could not take the snapshot.",
        () =>
          provider.createSnapshot(Number(row.hetznerId), {
            description: input.description,
          }),
      );
      await finish(provider, [created.action]);
      await syncStorageBox(db, provider, row);
      return { id: row.id, snapshotId: created.snapshotId };
    },
  });

  const deleteSnapshot = defineOperation({
    name: "storage_box.delete_snapshot",
    description: "Deletes a snapshot of a Storage Box. It cannot be restored.",
    input: snapshotInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedStorageBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const contents = await readContents(db, row.id);
      const snapshot = contents.snapshots.find(
        (entry) => entry.id === input.snapshotId,
      );
      if (!snapshot) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Snapshot not found.",
        });
      }
      return {
        summary: `Delete snapshot ${snapshot.name}`,
        effects: [
          `Delete snapshot ${snapshot.name} (${formatBytes(snapshot.sizeBytes)}) of "${row.name}". It cannot be restored`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const { row, provider } = await withBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const action = await callHetzner(
        "Soroi Deploy could not delete the snapshot.",
        () => provider.deleteSnapshot(Number(row.hetznerId), input.snapshotId),
      );
      await finish(provider, [action]);
      await syncStorageBox(db, provider, row);
      return { id: row.id, snapshotId: input.snapshotId };
    },
  });

  const enableSnapshotPlan = defineOperation({
    name: "storage_box.enable_snapshot_plan",
    description:
      "Takes automatic snapshots of a Storage Box on a schedule (UTC) and keeps the newest maxSnapshots. Free.",
    input: enableSnapshotPlanInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedStorageBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const time = `${String(input.hour).padStart(2, "0")}:${String(input.minute).padStart(2, "0")} UTC`;
      const day =
        input.dayOfWeek !== null
          ? `every week on day ${input.dayOfWeek}`
          : input.dayOfMonth !== null
            ? `every month on day ${input.dayOfMonth}`
            : "every day";
      return {
        summary: `Schedule snapshots of "${row.name}"`,
        effects: [
          `Take a snapshot of "${row.name}" ${day} at ${time}`,
          `Keep the newest ${input.maxSnapshots} automatic snapshots and delete older ones`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const { row, provider } = await withBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const action = await callHetzner(
        "Soroi Deploy could not schedule snapshots.",
        () =>
          provider.enableSnapshotPlan(Number(row.hetznerId), {
            maxSnapshots: input.maxSnapshots,
            hour: input.hour,
            minute: input.minute,
            dayOfWeek: input.dayOfWeek,
            dayOfMonth: input.dayOfMonth,
          }),
      );
      await finish(provider, [action]);
      await syncStorageBox(db, provider, row);
      return { id: row.id };
    },
  });

  const disableSnapshotPlan = defineOperation({
    name: "storage_box.disable_snapshot_plan",
    description:
      "Stops automatic snapshots of a Storage Box. Existing snapshots stay. Free.",
    input: storageBoxInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedStorageBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      if (!row.data.snapshotPlan)
        throw refuse(`"${row.name}" has no snapshot schedule.`);
      return {
        summary: `Stop scheduled snapshots of "${row.name}"`,
        effects: [
          `Stop automatic snapshots of "${row.name}". Existing snapshots stay`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const { row, provider } = await withBox(
        db,
        workspace.id,
        input.storageBoxId,
      );
      const action = await callHetzner(
        "Soroi Deploy could not stop the schedule.",
        () => provider.disableSnapshotPlan(Number(row.hetznerId)),
      );
      await finish(provider, [action]);
      await syncStorageBox(db, provider, row);
      return { id: row.id };
    },
  });

  return {
    create,
    remove,
    changeType,
    resetPassword,
    updateAccess,
    createSubaccount,
    deleteSubaccount,
    createSnapshot,
    deleteSnapshot,
    enableSnapshotPlan,
    disableSnapshotPlan,
  };
}

export const storageBoxOperations = createStorageBoxOperations();
