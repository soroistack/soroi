import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type BillingOutputs = inferRouterOutputs<AppRouter>["billing"];

export type BillingOverview = BillingOutputs["overview"];
export type UsageRow = BillingOverview["usage"][number];
export type InvoiceRow = BillingOverview["invoices"][number];
export type SellingPrices = BillingOutputs["pricing"];
