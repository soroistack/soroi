import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type ReportListItem = Outputs["reports"]["list"]["reports"][number];
export type ReportData = Outputs["reports"]["get"]["report"];
