import { z } from "zod/v4";

export const snapshotDescriptionSchema = z
  .string()
  .trim()
  .min(1, "Enter a description.")
  .max(100, "Use at most 100 characters.")
  .regex(/^[^\p{Cc}]+$/u, "Remove control characters.");

const imageId = z.uuid();

export const createSnapshotInput = z.object({
  // Orbit ID of the server to copy.
  serverId: z.uuid(),
  description: snapshotDescriptionSchema,
});

export const renameSnapshotInput = z.object({
  id: imageId,
  description: snapshotDescriptionSchema,
});

export const snapshotIdInput = z.object({ id: imageId });

export const restoreSnapshotInput = z.object({
  id: imageId,
  // Orbit ID of the server to rebuild. All its data is replaced.
  serverId: z.uuid(),
});

export const SNAPSHOT_OPERATIONS = [
  "snapshot.create",
  "snapshot.rename",
  "snapshot.delete",
  "snapshot.restore",
  "snapshot.convert_backup",
] as const;

export const planSnapshotInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("snapshot.create"),
    input: createSnapshotInput,
  }),
  z.object({
    operation: z.literal("snapshot.rename"),
    input: renameSnapshotInput,
  }),
  z.object({
    operation: z.literal("snapshot.delete"),
    input: snapshotIdInput,
  }),
  z.object({
    operation: z.literal("snapshot.restore"),
    input: restoreSnapshotInput,
  }),
  z.object({
    operation: z.literal("snapshot.convert_backup"),
    input: snapshotIdInput,
  }),
]);
