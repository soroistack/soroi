import type pg from "pg";
import type { BillingCard, BillingCompany } from "~/features/billing/billing";
import type { DeployUsage } from "~/features/billing/server/deploy-usage";
import { suiteApp } from "@soroi/suite/apps";
import { canSeeBilling } from "~/features/billing/billing";
import { readAccount } from "~/features/billing/server/accounts";
import { chargedPerApp } from "~/features/billing/server/charges";
import { listInvoices } from "~/features/billing/server/invoices";

type Person = { userId: string; workspaceId: string; role: string };

export async function loadBillingPage(
  person: Person,
  deps: {
    pool: pg.Pool;
    readDeploy: (person: Person) => Promise<DeployUsage>;
    takesCards: boolean;
    now?: Date;
  },
) {
  if (!canSeeBilling(person.role)) return { allowed: false as const };
  const { pool, takesCards } = deps;
  const month = (deps.now ?? new Date()).toISOString().slice(0, 7);
  const [deploy, charged, account, invoices] = await Promise.all([
    deps.readDeploy(person),
    chargedPerApp(pool, person.workspaceId, month),
    readAccount(pool, person.workspaceId),
    listInvoices(pool, person.workspaceId),
  ]);
  const costs = [
    ...(deploy.state === "ready"
      ? [
          {
            app: suiteApp("deploy").name,
            soFarCents: deploy.usage.monthToDateCents,
            fullMonthCents: deploy.usage.projectedMonthCents,
          },
        ]
      : []),
    ...charged
      .filter((row) => row.app !== "deploy")
      .map((row) => ({
        app: suiteApp(row.app).name,
        soFarCents: row.netCents,
        fullMonthCents: row.netCents,
      })),
  ];
  const card: BillingCard = {
    status: account.cardStatus,
    brand: account.cardBrand,
    last4: account.cardLast4,
  };
  const company: BillingCompany = {
    name: account.companyName,
    vatId: account.vatId,
    vatIdStatus: account.vatIdStatus,
  };
  return {
    allowed: true as const,
    deployState: deploy.state,
    costs,
    card,
    company,
    pastDueSince: account.pastDueSince?.toISOString() ?? null,
    takesCards,
    invoices,
  };
}
