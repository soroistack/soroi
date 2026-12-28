import type { DomainDeps } from "~/features/domains/server/domain-deps";
import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import { alertOperators } from "~/features/domains/server/orders";
import { RegistrarBalance } from "~/features/domains/server/schema";
import { eurCents } from "~/features/domains/server/selling-price";
import { loadPricing } from "~/features/domains/server/service";
import { REGISTRAR_IDS } from "~/providers/registrar/capabilities";

// Reads each registrar's prepaid balance. Below the threshold, operators get one email per low
// stretch: the alert resets once the balance is back above it.
export async function checkRegistrarBalances(db: DbOrTx, deps: DomainDeps) {
  const now = deps.now();
  const [registrars, config, pricing] = await Promise.all([
    deps.registrars(),
    deps.config(),
    loadPricing(db, deps),
  ]);
  const results: { registrar: string; eurCents: number; low: boolean }[] = [];
  for (const id of REGISTRAR_IDS) {
    const registrar = registrars[id];
    if (!registrar) continue;
    let balance;
    try {
      balance = await registrar.getBalance();
    } catch (error) {
      console.error(`Reading the ${id} balance failed`, error);
      continue;
    }
    const balanceEurCents = eurCents(balance, pricing.usdEurRate);
    const low = balanceEurCents < config.lowBalanceEurCents;
    const [previous] = await db
      .select()
      .from(RegistrarBalance)
      .where(eq(RegistrarBalance.registrar, id));
    const alert = low && !previous?.alertedAt;
    const values = {
      balance,
      balanceEurCents,
      checkedAt: now,
      lowSince: low ? (previous?.lowSince ?? now) : null,
      alertedAt: low ? (previous?.alertedAt ?? (alert ? now : null)) : null,
    };
    await db
      .insert(RegistrarBalance)
      .values({ registrar: id, ...values })
      .onConflictDoUpdate({ target: RegistrarBalance.registrar, set: values });
    if (alert) {
      const euros = (cents: number) => `€${(cents / 100).toFixed(2)}`;
      await alertOperators(deps, {
        subject: `Soroi Deploy: ${id} balance is low (${euros(balanceEurCents)})`,
        title: `${id} balance is low`,
        mark: id,
        body: [
          `The ${id} prepaid balance is ${euros(balanceEurCents)}, below ${euros(config.lowBalanceEurCents)}. Domain purchases and renewals fail and get refunded until it is topped up.`,
        ],
      });
      await recordEvent(db, {
        workspaceId: null,
        actor: SYSTEM_AUDIT_ACTOR,
        type: "registrar.balance_low",
        subject: { type: "registrar", id: null, label: id },
        details: {
          balanceEurCents,
          thresholdEurCents: config.lowBalanceEurCents,
        },
      });
    }
    results.push({ registrar: id, eurCents: balanceEurCents, low });
  }
  return results;
}
