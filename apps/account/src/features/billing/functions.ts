import { appUrl } from "@soroi/suite/urls";
import { createServerFn } from "@tanstack/react-start";
import { loadBillingPage } from "~/features/billing/server/billing-page";
import { readDeployBilling } from "~/features/billing/server/deploy-summary";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

export const getBilling = createServerFn().handler(async () => {
  const [user, current] = await Promise.all([
    auth.user(),
    auth.workspaces.current(),
  ]);
  if (!user || !current) throw new Error("forbidden");
  return loadBillingPage(
    {
      userId: user.id,
      workspaceId: current.workspace.id,
      role: current.role,
    },
    {
      pool,
      readDeploy: ({ userId, workspaceId }) =>
        readDeployBilling(
          { userId, workspaceId },
          {
            url: appUrl("deploy", env.SOROI_DOMAIN, "/api/billing/summary"),
            secret: env.DEPLOY_RELAY_SECRET,
          },
        ),
    },
  );
});
