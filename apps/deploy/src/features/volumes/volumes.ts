import { z } from "zod/v4";
import { MAX_RESOURCE_NAME_LENGTH } from "~/features/cloud-resources/cloud-resources";
import { LOCATION_CODES } from "~/features/locations/locations";

// Hetzner volume limits.
export const MIN_VOLUME_GB = 10;
export const MAX_VOLUME_GB = 10_240;

export const VOLUME_FORMATS = ["ext4", "xfs", "none"] as const;

export type VolumeFormatChoice = (typeof VOLUME_FORMATS)[number];

export const volumeNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(
    MAX_RESOURCE_NAME_LENGTH,
    `Use at most ${MAX_RESOURCE_NAME_LENGTH} characters.`,
  )
  .regex(
    /^[a-zA-Z0-9]([a-zA-Z0-9._-]*[a-zA-Z0-9])?$/,
    "Use letters, digits, dots, dashes and underscores. Start and end with a letter or digit.",
  );

export const volumeSizeSchema = z
  .number()
  .int("Use whole gigabytes.")
  .min(MIN_VOLUME_GB, `Volumes are at least ${MIN_VOLUME_GB} GB.`)
  .max(MAX_VOLUME_GB, `Volumes are at most ${MAX_VOLUME_GB} GB.`);

const volumeId = z.uuid();

export const createVolumeInput = z.object({
  name: volumeNameSchema,
  sizeGb: volumeSizeSchema,
  location: z.enum(LOCATION_CODES),
  format: z.enum(VOLUME_FORMATS).default("ext4"),
  // Orbit ID of a server in the same location. The volume is attached right after create.
  serverId: z.uuid().optional(),
  automount: z.boolean().default(true),
});

export const attachVolumeInput = z.object({
  id: volumeId,
  serverId: z.uuid(),
  automount: z.boolean().default(true),
});

export const resizeVolumeInput = z.object({
  id: volumeId,
  sizeGb: volumeSizeSchema,
});

export const renameVolumeInput = z.object({
  id: volumeId,
  name: volumeNameSchema,
});

export const volumeIdInput = z.object({ id: volumeId });

export const quoteVolumeInput = z.object({
  sizeGb: volumeSizeSchema,
  location: z.enum(LOCATION_CODES),
});

export const VOLUME_OPERATIONS = [
  "volume.create",
  "volume.attach",
  "volume.detach",
  "volume.resize",
  "volume.rename",
  "volume.delete",
] as const;

export const planVolumeInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("volume.create"), input: createVolumeInput }),
  z.object({ operation: z.literal("volume.attach"), input: attachVolumeInput }),
  z.object({ operation: z.literal("volume.detach"), input: volumeIdInput }),
  z.object({ operation: z.literal("volume.resize"), input: resizeVolumeInput }),
  z.object({ operation: z.literal("volume.rename"), input: renameVolumeInput }),
  z.object({ operation: z.literal("volume.delete"), input: volumeIdInput }),
]);

// Shell commands that put a volume to use on a Linux server.
export function mountCommands(input: {
  linuxDevice: string;
  name: string;
  format: string | null;
}) {
  const mountPoint = `/mnt/${input.name}`;
  const fsType = input.format ?? "ext4";
  const lines = [];
  if (input.format === null) {
    lines.push(`mkfs.ext4 -F ${input.linuxDevice}`);
  }
  lines.push(
    `mkdir -p ${mountPoint}`,
    `mount -o discard,defaults ${input.linuxDevice} ${mountPoint}`,
    `echo "${input.linuxDevice} ${mountPoint} ${fsType} discard,nofail,defaults 0 0" >> /etc/fstab`,
  );
  return { mountPoint, commands: lines.join("\n") };
}
