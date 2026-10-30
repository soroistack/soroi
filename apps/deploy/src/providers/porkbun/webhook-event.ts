import { z } from "zod/v4";

const envelopeSchema = z.object({
  event: z.string().min(1).max(100),
  id: z.string().min(1).max(100),
  data: z.record(z.string(), z.unknown()).default({}),
});

const domainData = z.object({
  domain: z.string().min(3).max(253),
  expireDate: z.string().optional(),
  daysToExpire: z.number().optional(),
});

// The facts Orbit reads from a Porkbun webhook. DNS and account events are "other":
// Orbit hosts DNS itself, so they carry nothing it needs.
export type PorkbunEvent = { id: string; type: string } & (
  | { kind: "registered" | "renewed"; domain: string; expiresAt: Date | null }
  | { kind: "transfer_completed"; domain: string }
  | {
      kind: "expiring";
      domain: string;
      daysToExpire: number | null;
      expiresAt: Date | null;
    }
  | { kind: "other" }
);

// Porkbun dates in `data` are UTC "YYYY-MM-DD HH:MM:SS".
function utcDate(value: string | undefined) {
  if (!value) return null;
  const date = new Date(`${value.trim().replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Parse only after the signature check. Null when the body is not a Porkbun event.
export function parsePorkbunEvent(rawBody: string): PorkbunEvent | null {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return null;
  }
  const envelope = envelopeSchema.safeParse(json);
  if (!envelope.success) return null;
  const { event, id } = envelope.data;
  const base = { id, type: event };
  const data = domainData.safeParse(envelope.data.data);
  if (!data.success) return { ...base, kind: "other" };
  const domain = data.data.domain.toLowerCase();
  switch (event) {
    case "domain.registered":
    case "domain.renewed":
      return {
        ...base,
        kind: event === "domain.registered" ? "registered" : "renewed",
        domain,
        expiresAt: utcDate(data.data.expireDate),
      };
    case "domain.transfer.completed":
      return { ...base, kind: "transfer_completed", domain };
    case "domain.expiring":
      return {
        ...base,
        kind: "expiring",
        domain,
        daysToExpire: data.data.daysToExpire ?? null,
        expiresAt: utcDate(data.data.expireDate),
      };
    default:
      return { ...base, kind: "other" };
  }
}
