import type { PurchaseRequest } from "@soroi/suite/billing";
import type pg from "pg";
import type { BillingApp } from "~/features/billing/server/app-message";
import type { StripeGateway } from "~/features/billing/server/stripe";
import { z } from "zod/v4";
import { readAppMessage } from "~/features/billing/server/app-message";
import { MAX_CHARGE_CENTS } from "~/features/billing/server/charges";
import {
  payPurchase,
  refundPurchase,
  voidPurchase,
} from "~/features/billing/server/purchases";

const purchaseKey = z.string().min(1).max(200);

const purchaseRequest: z.ZodType<PurchaseRequest> = z.discriminatedUnion(
  "type",
  [
    z.strictObject({
      type: z.literal("pay"),
      workspaceId: z.uuid(),
      key: purchaseKey,
      description: z.string().min(1).max(500),
      netCents: z.int().min(1).max(MAX_CHARGE_CENTS),
      session: z.enum(["on_session", "off_session"]),
    }),
    z.strictObject({
      type: z.literal("void"),
      workspaceId: z.uuid(),
      key: purchaseKey,
    }),
    z.strictObject({
      type: z.literal("refund"),
      workspaceId: z.uuid(),
      invoiceId: z.uuid(),
    }),
  ],
);

export async function handlePurchaseRequest(
  request: Request,
  deps: {
    pool: pg.Pool;
    apps: BillingApp[];
    gateway: StripeGateway | null;
    now?: Date;
  },
) {
  const message = await readAppMessage(
    request,
    "purchase",
    deps.apps,
    deps.now,
  );
  if (!message) {
    return Response.json({ error: "invalid_message" }, { status: 401 });
  }
  const wanted = purchaseRequest.safeParse(message.data);
  if (!wanted.success) {
    return Response.json({ error: "invalid_purchase" }, { status: 400 });
  }
  const { pool, gateway } = deps;
  if (!gateway) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  const { app } = message;
  const { data } = wanted;
  switch (data.type) {
    case "pay":
      return Response.json(await payPurchase(pool, gateway, app, data));
    case "void":
      return Response.json(await voidPurchase(pool, gateway, app, data));
    case "refund":
      return Response.json(await refundPurchase(pool, gateway, app, data));
  }
}
