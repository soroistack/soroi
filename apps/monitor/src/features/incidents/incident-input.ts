import { z } from "zod/v4";
import {
  INCIDENT_IMPACTS,
  INCIDENT_STATUSES,
  MAINTENANCE_STATUSES,
} from "~/features/incidents/statuses";

const title = z.string().trim().min(1, "Give it a title.").max(160);
const body = z.string().trim().min(1, "Write what is going on.").max(5000);
const monitorIds = z.array(z.uuid()).max(100).default([]);

export const newIncidentInput = z.discriminatedUnion("kind", [
  z.object({
    id: z.uuid().optional(),
    kind: z.literal("incident"),
    title,
    impact: z.enum(INCIDENT_IMPACTS),
    status: z.enum(INCIDENT_STATUSES).default("investigating"),
    body,
    monitorIds,
  }),
  z.object({
    id: z.uuid().optional(),
    kind: z.literal("maintenance"),
    title,
    body,
    monitorIds,
    startsAt: z.date(),
    endsAt: z.date(),
  }),
]);

export type NewIncidentInput = z.input<typeof newIncidentInput>;

export const updateInput = z.object({
  updateId: z.uuid().optional(),
  status: z.enum([...INCIDENT_STATUSES, ...MAINTENANCE_STATUSES]),
  body,
});

export const editIncidentInput = z.object({
  title,
  impact: z.enum(INCIDENT_IMPACTS).optional(),
  monitorIds,
  startsAt: z.date().optional(),
  endsAt: z.date().optional(),
});

export type EditIncidentInput = z.input<typeof editIncidentInput>;

export const postmortemInput = z
  .string()
  .trim()
  .max(50_000)
  .nullable()
  .transform((value) => value || null);
