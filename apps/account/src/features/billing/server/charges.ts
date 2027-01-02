import type { SuiteAppId } from "@soroi/suite/apps";
import type pg from "pg";
import { z } from "zod/v4";

export const MAX_CHARGE_CENTS = 10_000_000;
const MAX_LINES = 250;

export const chargeReport = z
  .strictObject({
    workspaceId: z.uuid(),
    key: z.string().min(1).max(200),
    month: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/),
    lines: z
      .array(
        z.strictObject({
          description: z.string().min(1).max(500),
          netCents: z.int().min(1).max(MAX_CHARGE_CENTS),
        }),
      )
      .min(1)
      .max(MAX_LINES),
  })
  .refine((report) => totalOf(report.lines) <= MAX_CHARGE_CENTS, {
    message: "The charge is over the limit.",
  });

export type ChargeReport = z.infer<typeof chargeReport>;

function totalOf(lines: { netCents: number }[]) {
  return lines.reduce((sum, line) => sum + line.netCents, 0);
}

export type RecordedCharge =
  | { ok: true; repeated: boolean; netCents: number }
  | { ok: false; reason: "unknown_workspace" | "different_charge" };

export async function recordCharge(
  pool: pg.Pool,
  app: SuiteAppId,
  report: ChargeReport,
): Promise<RecordedCharge> {
  const netCents = totalOf(report.lines);
  const values = [
    app,
    report.key,
    report.workspaceId,
    report.month,
    JSON.stringify(report.lines),
  ];
  const inserted = await pool.query(
    `insert into billing.charges (app, charge_key, workspace_id, month, lines, net_cents)
     select $1, $2, id, $4, $5::jsonb, $6 from auth.workspaces where id = $3
     on conflict (app, charge_key) do nothing`,
    [...values, netCents],
  );
  if (inserted.rowCount === 1) return { ok: true, repeated: false, netCents };
  const { rows } = await pool.query<{ same: boolean }>(
    `select workspace_id = $3 and month = $4 and lines = $5::jsonb as same
     from billing.charges where app = $1 and charge_key = $2`,
    values,
  );
  if (!rows[0]) return { ok: false, reason: "unknown_workspace" };
  if (!rows[0].same) return { ok: false, reason: "different_charge" };
  return { ok: true, repeated: true, netCents };
}

export async function chargedPerApp(
  pool: pg.Pool,
  workspaceId: string,
  month: string,
) {
  const { rows } = await pool.query<{ app: SuiteAppId; netCents: number }>(
    `select app, sum(net_cents)::float8 as "netCents" from billing.charges
     where workspace_id = $1 and month = $2 group by app order by app`,
    [workspaceId, month],
  );
  return rows;
}
