import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { DEFAULT_CAP_CEILING_CENTS } from "~/features/billing/billing";
import { WorkspaceBilling } from "~/features/billing/server/schema";
import { env } from "~/platform/env";

export type WorkspaceBillingRow = typeof WorkspaceBilling.$inferSelect;

function defaultsFor(workspaceId: string): WorkspaceBillingRow {
  const now = new Date();
  return {
    workspaceId,
    stripeCustomerId: null,
    stripePaymentMethodId: null,
    cardStatus: "none",
    cardBrand: null,
    cardLast4: null,
    spendCapCents: Math.min(
      env.DEFAULT_SPEND_CAP_CENTS,
      DEFAULT_CAP_CEILING_CENTS,
    ),
    capCeilingCents: DEFAULT_CAP_CEILING_CENTS,
    paymentState: "ok",
    pastDueSince: null,
    unpaidStage: "none",
    companyName: null,
    vatId: null,
    vatIdStatus: null,
    createdAt: now,
    updatedAt: now,
  };
}

// The stored row, or the defaults when the workspace has none yet. Never writes.
export async function getWorkspaceBilling(
  db: DbOrTx,
  workspaceId: string,
): Promise<WorkspaceBillingRow> {
  const [row] = await db
    .select()
    .from(WorkspaceBilling)
    .where(eq(WorkspaceBilling.workspaceId, workspaceId));
  return row ?? defaultsFor(workspaceId);
}

export async function updateWorkspaceBilling(
  db: DbOrTx,
  workspaceId: string,
  changes: Partial<Omit<WorkspaceBillingRow, "workspaceId" | "createdAt">>,
): Promise<WorkspaceBillingRow> {
  const {
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...defaults
  } = defaultsFor(workspaceId);
  const [row] = await db
    .insert(WorkspaceBilling)
    .values({ ...defaults, ...changes })
    .onConflictDoUpdate({ target: WorkspaceBilling.workspaceId, set: changes })
    .returning();
  if (!row) throw new Error("Workspace billing upsert returned no row.");
  return row;
}

export async function findBillingByCustomer(db: DbOrTx, customerId: string) {
  const [row] = await db
    .select()
    .from(WorkspaceBilling)
    .where(eq(WorkspaceBilling.stripeCustomerId, customerId));
  return row ?? null;
}

export async function findBillingByPaymentMethod(
  db: DbOrTx,
  paymentMethodId: string,
) {
  const [row] = await db
    .select()
    .from(WorkspaceBilling)
    .where(eq(WorkspaceBilling.stripePaymentMethodId, paymentMethodId));
  return row ?? null;
}
