import type pg from "pg";
import type {
  CardDetails,
  StripeGateway,
} from "~/features/billing/server/stripe";
import { readAccount, saveAccount } from "~/features/billing/server/accounts";
import { sendSavedCompany } from "~/features/billing/server/company";

type Workspace = { id: string; name: string };

async function ensureCustomer(
  pool: pg.Pool,
  gateway: StripeGateway,
  workspace: Workspace,
  email: string,
) {
  const account = await readAccount(pool, workspace.id);
  let customerId = account.stripeCustomerId;
  if (!customerId) {
    const customer = await gateway.createCustomer({
      workspaceId: workspace.id,
      name: workspace.name,
      email,
    });
    customerId = customer.id;
    await saveAccount(pool, workspace.id, { stripeCustomerId: customerId });
  }
  if (!account.stripeCustomerId || (account.vatId && !account.vatIdStatus)) {
    await sendSavedCompany(pool, gateway, { workspace, customerId, account });
  }
  return customerId;
}

export async function startCard(
  pool: pg.Pool,
  gateway: StripeGateway,
  input: { workspace: Workspace; email: string },
) {
  const customerId = await ensureCustomer(
    pool,
    gateway,
    input.workspace,
    input.email,
  );
  return gateway.createSetupIntent(customerId);
}

export function saveCard(
  pool: pg.Pool,
  workspaceId: string,
  card: CardDetails,
) {
  return saveAccount(pool, workspaceId, {
    stripePaymentMethodId: card.paymentMethodId,
    cardStatus: "active",
    cardBrand: card.brand,
    cardLast4: card.last4,
  });
}

export async function saveNewestCard(
  pool: pg.Pool,
  gateway: StripeGateway,
  workspaceId: string,
) {
  const { stripeCustomerId } = await readAccount(pool, workspaceId);
  const card = stripeCustomerId
    ? await gateway.latestCard(stripeCustomerId)
    : null;
  if (!stripeCustomerId || !card) return false;
  await gateway.makeDefaultCard(stripeCustomerId, card.paymentMethodId);
  await saveCard(pool, workspaceId, card);
  return true;
}

export function removeCard(pool: pg.Pool, workspaceId: string) {
  return saveAccount(pool, workspaceId, {
    stripePaymentMethodId: null,
    cardStatus: "none",
    cardBrand: null,
    cardLast4: null,
  });
}
