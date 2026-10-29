import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type FirewallRow = Outputs["firewalls"]["list"][number];
export type FirewallDetailData = Outputs["firewalls"]["get"];
