import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type NetworkRow = Outputs["networks"]["list"][number];
export type NetworkDetailData = Outputs["networks"]["get"];
