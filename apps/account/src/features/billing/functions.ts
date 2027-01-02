import { appUrl } from "@soroi/suite/urls";
import { notFound, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { canSeeBilling } from "~/features/billing/billing";
import { loadBillingPage } from "~/features/billing/server/billing-page";
import {
  readDeployBilling,
  readDeployInvoice,
} from "~/features/billing/server/deploy-billing";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

async function currentPerson() {
  const [user, current] = await Promise.all([
    auth.user(),
    auth.workspaces.current(),
  ]);
  if (!user || !current) throw new Error("forbidden");
  return {
    userId: user.id,
    workspaceId: current.workspace.id,
    role: current.role,
  };
}

function deployAccess(path: string) {
  return {
    url: appUrl("deploy", env.SOROI_DOMAIN, path),
    secret: env.DEPLOY_RELAY_SECRET,
  };
}

export const getBilling = createServerFn().handler(async () =>
  loadBillingPage(await currentPerson(), {
    pool,
    readDeploy: ({ userId, workspaceId }) =>
      readDeployBilling(
        { userId, workspaceId },
        deployAccess("/api/billing/summary"),
      ),
  }),
);

export const getInvoice = createServerFn()
  .validator(z.object({ invoiceId: z.string() }))
  .handler(async ({ data }) => {
    const { userId, workspaceId, role } = await currentPerson();
    if (!canSeeBilling(role)) throw redirect({ to: "/billing" });
    const invoice = await readDeployInvoice(
      { userId, workspaceId, invoiceId: data.invoiceId },
      deployAccess("/api/billing/invoice"),
    );
    if (invoice.state === "missing") throw notFound();
    return invoice;
  });
