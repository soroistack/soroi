import { z } from "zod/v4";
import { MAX_RESOURCE_NAME_LENGTH } from "~/features/cloud-resources/cloud-resources";

// Hetzner allows at most 10 servers in one spread group.
export const MAX_SERVERS_PER_GROUP = 10;

export const placementGroupNameSchema = z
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

export const createPlacementGroupInput = z.object({
  name: placementGroupNameSchema,
});

export const placementGroupIdInput = z.object({ id: z.uuid() });

export const PLACEMENT_GROUP_OPERATIONS = [
  "placement_group.create",
  "placement_group.delete",
] as const;

export const planPlacementGroupInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("placement_group.create"),
    input: createPlacementGroupInput,
  }),
  z.object({
    operation: z.literal("placement_group.delete"),
    input: placementGroupIdInput,
  }),
]);
