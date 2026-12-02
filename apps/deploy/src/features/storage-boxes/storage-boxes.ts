import { z } from "zod/v4";
import { LOCATION_CODES } from "~/features/locations/locations";
import { resourceNameSchema } from "~/features/networks/networks";

export const ACCESS_KEYS = [
  "ssh",
  "samba",
  "webdav",
  "zfs",
  "reachableExternally",
] as const;
export type AccessKey = (typeof ACCESS_KEYS)[number];

export const ACCESS_LABELS: Record<AccessKey, string> = {
  ssh: "SSH (SFTP, SCP, rsync, Borg)",
  samba: "Samba (SMB/CIFS)",
  webdav: "WebDAV",
  zfs: "ZFS snapshot folder",
  reachableExternally: "Reachable from outside the cloud",
};

const id = (what: string) =>
  z.uuid().describe(`The Soroi Deploy ID of the ${what}.`);
const storageBoxId = id("Storage Box");

const typeName = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^bx\d{2,3}$/, "Pick a Storage Box type, e.g. bx11.")
  .describe("Storage Box type, e.g. bx11 (1 TB), bx21 (5 TB).");

export const accessSchema = z.object({
  ssh: z.boolean().default(true),
  samba: z.boolean().default(false),
  webdav: z.boolean().default(false),
  zfs: z.boolean().default(false),
  reachableExternally: z
    .boolean()
    .default(false)
    .describe(
      "Allow connections from outside the data center network. Off means only servers in the cloud can connect.",
    ),
});

export const createStorageBoxInput = z.object({
  name: resourceNameSchema,
  type: typeName,
  location: z
    .enum(LOCATION_CODES)
    .describe("Location code. Storage Boxes are sold in fsn1 and hel1."),
  access: accessSchema.default({
    ssh: true,
    samba: false,
    webdav: false,
    zfs: false,
    reachableExternally: false,
  }),
});

export const storageBoxInput = z.object({ storageBoxId });

export const changeStorageBoxTypeInput = z.object({
  storageBoxId,
  type: typeName,
});

export const updateAccessInput = z.object({
  storageBoxId,
  access: z.object({
    ssh: z.boolean().optional(),
    samba: z.boolean().optional(),
    webdav: z.boolean().optional(),
    zfs: z.boolean().optional(),
    reachableExternally: z.boolean().optional(),
  }),
});

export const homeDirectorySchema = z
  .string()
  .trim()
  .min(1, "Enter a folder, e.g. backups/web-1.")
  .max(200, "Use at most 200 characters.")
  .regex(
    /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/,
    "Use a relative folder such as backups/web-1, without spaces.",
  )
  .refine(
    (value) => !value.split("/").some((part) => part === ".." || part === "."),
    'The folder cannot contain "." or "..".',
  )
  .describe(
    "The sub-account's home folder inside the Storage Box, e.g. backups/web-1. It cannot see files outside it.",
  );

export const createSubaccountInput = z.object({
  storageBoxId,
  homeDirectory: homeDirectorySchema,
  description: z.string().trim().max(100).optional(),
  access: z
    .object({
      ssh: z.boolean().default(true),
      samba: z.boolean().default(false),
      webdav: z.boolean().default(false),
      reachableExternally: z.boolean().default(false),
      readonly: z.boolean().default(false),
    })
    .default({
      ssh: true,
      samba: false,
      webdav: false,
      reachableExternally: false,
      readonly: false,
    }),
});

export const subaccountInput = z.object({
  storageBoxId,
  subaccountId: z
    .int()
    .positive()
    .describe("The sub-account ID from get_storage_box."),
});

export const createSnapshotInput = z.object({
  storageBoxId,
  description: z.string().trim().max(100).optional(),
});

export const snapshotInput = z.object({
  storageBoxId,
  snapshotId: z
    .int()
    .positive()
    .describe("The snapshot ID from get_storage_box."),
});

export const enableSnapshotPlanInput = z
  .object({
    storageBoxId,
    maxSnapshots: z
      .int()
      .min(1)
      .max(100)
      .describe("Snapshots to keep. Older ones are deleted."),
    hour: z.int().min(0).max(23).describe("Hour of day, UTC."),
    minute: z.int().min(0).max(59),
    dayOfWeek: z
      .int()
      .min(1)
      .max(7)
      .nullable()
      .default(null)
      .describe("1 = Monday … 7 = Sunday. Null for every day."),
    dayOfMonth: z
      .int()
      .min(1)
      .max(31)
      .nullable()
      .default(null)
      .describe("Day of month. Null for every day."),
  })
  .refine(
    (input) => input.dayOfWeek === null || input.dayOfMonth === null,
    "Pick a day of the week or a day of the month, not both.",
  );

export const revealPasswordInput = z.object({ secretId: z.uuid() });

export const STORAGE_BOX_OPERATIONS = [
  "storage_box.create",
  "storage_box.delete",
  "storage_box.change_type",
  "storage_box.reset_password",
  "storage_box.update_access_settings",
  "storage_box.create_subaccount",
  "storage_box.delete_subaccount",
  "storage_box.create_snapshot",
  "storage_box.delete_snapshot",
  "storage_box.enable_snapshot_plan",
  "storage_box.disable_snapshot_plan",
] as const;

export const planStorageBoxInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("storage_box.create"),
    input: createStorageBoxInput,
  }),
  z.object({
    operation: z.literal("storage_box.delete"),
    input: storageBoxInput,
  }),
  z.object({
    operation: z.literal("storage_box.change_type"),
    input: changeStorageBoxTypeInput,
  }),
  z.object({
    operation: z.literal("storage_box.reset_password"),
    input: storageBoxInput,
  }),
  z.object({
    operation: z.literal("storage_box.update_access_settings"),
    input: updateAccessInput,
  }),
  z.object({
    operation: z.literal("storage_box.create_subaccount"),
    input: createSubaccountInput,
  }),
  z.object({
    operation: z.literal("storage_box.delete_subaccount"),
    input: subaccountInput,
  }),
  z.object({
    operation: z.literal("storage_box.create_snapshot"),
    input: createSnapshotInput,
  }),
  z.object({
    operation: z.literal("storage_box.delete_snapshot"),
    input: snapshotInput,
  }),
  z.object({
    operation: z.literal("storage_box.enable_snapshot_plan"),
    input: enableSnapshotPlanInput,
  }),
  z.object({
    operation: z.literal("storage_box.disable_snapshot_plan"),
    input: storageBoxInput,
  }),
]);

export function formatBytes(bytes: number) {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value >= 100 || unit === 0 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unit]}`;
}
