import type { CardFormSecrets } from "~/features/billing/billing";
import { appUrl } from "@soroi/suite/urls";
import { notFound, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { canSeeBilling, TEST_CARDS } from "~/features/billing/billing";
import { companyDetails } from "~/features/billing/company-details";
import { loadBillingPage } from "~/features/billing/server/billing-page";
import {
  saveCard,
  saveNewestCard,
  startCard,
} from "~/features/billing/server/cards";
import { setCompany } from "~/features/billing/server/company";
import { readDeployUsage } from "~/features/billing/server/deploy-usage";
import { readInvoice } from "~/features/billing/server/invoices";
import { stripeFromEnv } from "~/features/billing/server/stripe-from-env";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";
import { isSameOrigin } from "~/platform/same-origin";

async function currentPerson() {
  const [user, current] = await Promise.all([
    auth.user(),
    auth.workspaces.current(),
  ]);
  if (!user || !current) throw new Error("forbidden");
  return { user, workspace: current.workspace, role: current.role };
}

async function billingManager() {
  const person = await currentPerson();
  if (!isSameOrigin() || !canSeeBilling(person.role)) {
    throw new Error("forbidden");
  }
  return person;
}

export const getBilling = createServerFn().handler(async () => {
  const { user, workspace, role } = await currentPerson();
  return loadBillingPage(
    { userId: user.id, workspaceId: workspace.id, role },
    {
      pool,
      takesCards: stripeFromEnv() !== null,
      readDeploy: ({ userId, workspaceId }) =>
        readDeployUsage(
          { userId, workspaceId },
          {
            url: appUrl("deploy", env.SOROI_DOMAIN, "/api/billing/usage"),
            secret: env.DEPLOY_RELAY_SECRET,
          },
        ),
    },
  );
});

export const getInvoice = createServerFn()
  .validator(z.object({ invoiceId: z.string() }))
  .handler(async ({ data }) => {
    const { workspace, role } = await currentPerson();
    if (!canSeeBilling(role)) throw redirect({ to: "/billing" });
    const invoice = await readInvoice(pool, workspace.id, data.invoiceId);
    if (!invoice) throw notFound();
    return invoice;
  });

export const saveCompany = createServerFn({ method: "POST" })
  .validator(z.object({ companyName: z.string(), vatId: z.string() }))
  .handler(async ({ data }) => {
    const { workspace } = await billingManager();
    const details = companyDetails.safeParse(data);
    if (!details.success) {
      return {
        ok: false as const,
        message: details.error.issues[0]?.message ?? "Check the details.",
      };
    }
    return setCompany(pool, stripeFromEnv(), { workspace, ...details.data });
  });

export const openCardForm = createServerFn({ method: "POST" }).handler(
  async (): Promise<CardFormSecrets | null> => {
    const { user, workspace } = await billingManager();
    const gateway = stripeFromEnv();
    if (!gateway) throw new Error("Stripe is not set up.");
    const { clientSecret } = await startCard(pool, gateway, {
      workspace,
      email: user.email,
    });
    return env.STRIPE_PUBLISHABLE_KEY
      ? { clientSecret, publishableKey: env.STRIPE_PUBLISHABLE_KEY }
      : null;
  },
);

export const finishCardForm = createServerFn({ method: "POST" }).handler(
  async () => {
    const { workspace } = await billingManager();
    const gateway = stripeFromEnv();
    if (!gateway) throw new Error("Stripe is not set up.");
    return { saved: await saveNewestCard(pool, gateway, workspace.id) };
  },
);

export const saveTestCard = createServerFn({ method: "POST" })
  .validator(z.object({ last4: z.string() }))
  .handler(async ({ data }) => {
    const { workspace } = await billingManager();
    const card = TEST_CARDS.find(({ last4 }) => last4 === data.last4);
    if (env.APP_ENV !== "development" || env.STRIPE_SECRET_KEY || !card) {
      throw new Error("forbidden");
    }
    await saveCard(pool, workspace.id, {
      ...card,
      paymentMethodId: `pm_test_${workspace.id}`,
    });
  });
