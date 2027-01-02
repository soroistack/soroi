import { randomUUID } from "node:crypto";
import type pg from "pg";
import type { VatIdStatus } from "~/features/billing/billing";
import type { CompanyDetails } from "~/features/billing/company-details";
import type { BillingAccount } from "~/features/billing/server/accounts";
import type { StripeGateway } from "~/features/billing/server/stripe";
import { readAccount, saveAccount } from "~/features/billing/server/accounts";

type Workspace = { id: string; name: string };

export async function setCompany(
  pool: pg.Pool,
  gateway: StripeGateway | null,
  input: CompanyDetails & { workspace: Workspace },
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { workspace, companyName, vatId } = input;
  const { stripeCustomerId } = await readAccount(pool, workspace.id);
  let vatIdStatus: VatIdStatus | null = null;
  if (stripeCustomerId) {
    if (!gateway) throw new Error("There is a Stripe customer but no key.");
    const sent = await gateway.setCompany(stripeCustomerId, {
      name: companyName ?? workspace.name,
      vatId,
      idempotencyKey: `soroi-vat-id-${randomUUID()}`,
    });
    if (!sent.ok) return sent;
    vatIdStatus = sent.vatIdStatus;
  }
  await saveAccount(pool, workspace.id, { companyName, vatId, vatIdStatus });
  return { ok: true };
}

export async function sendSavedCompany(
  pool: pg.Pool,
  gateway: StripeGateway,
  input: { workspace: Workspace; customerId: string; account: BillingAccount },
) {
  const { workspace, customerId, account } = input;
  if (!account.companyName && !account.vatId) return;
  const sent = await gateway.setCompany(customerId, {
    name: account.companyName ?? workspace.name,
    vatId: account.vatId,
    idempotencyKey: `soroi-vat-id-${customerId}-${account.vatId ?? "none"}`,
  });
  await saveAccount(
    pool,
    workspace.id,
    sent.ok
      ? { vatIdStatus: sent.vatIdStatus }
      : { vatId: null, vatIdStatus: null },
  );
}
