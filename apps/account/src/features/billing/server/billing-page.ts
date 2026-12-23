import type pg from "pg";
import type { DeployBilling } from "~/features/billing/server/deploy-summary";
import { suiteApp } from "@soroi/suite/apps";
import { canSeeBilling } from "~/features/billing/billing";
import { chargedPerApp } from "~/features/billing/server/charges";

type Person = { userId: string; workspaceId: string; role: string };

// Everything the Billing page shows. A person without the right gets no numbers, not even hidden ones.
export async function loadBillingPage(
  person: Person,
  deps: {
    pool: pg.Pool;
    readDeploy: (person: Person) => Promise<DeployBilling>;
    now?: Date;
  },
) {
  if (!canSeeBilling(person.role)) return { allowed: false as const };
  const month = (deps.now ?? new Date()).toISOString().slice(0, 7);
  const [deploy, charged] = await Promise.all([
    deps.readDeploy(person),
    chargedPerApp(deps.pool, person.workspaceId, month),
  ]);
  const costs = [
    ...(deploy.state === "ready"
      ? [
          {
            app: suiteApp("deploy").name,
            soFarCents: deploy.summary.monthToDateCents,
            fullMonthCents: deploy.summary.projectedMonthCents,
          },
        ]
      : []),
    // Deploy's own numbers above are live. Its reported charges are the same money, so they do not count again.
    ...charged
      .filter((row) => row.app !== "deploy")
      .map((row) => ({
        app: suiteApp(row.app).name,
        soFarCents: row.netCents,
        fullMonthCents: row.netCents,
      })),
  ];
  return { allowed: true as const, deploy, costs };
}
