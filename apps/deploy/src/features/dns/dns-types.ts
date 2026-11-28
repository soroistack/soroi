import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type ZoneRow = Outputs["dns"]["list"][number];
export type ZoneDetailData = Outputs["dns"]["get"];
export type RecordSetRow = ZoneDetailData["recordSets"][number];
export type ZoneServer = ZoneDetailData["servers"][number];
