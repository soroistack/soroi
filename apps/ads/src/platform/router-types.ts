import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

// Types for UI code, so it never imports from server/.
export type RouterOutputs = inferRouterOutputs<AppRouter>;
export type MonthData = RouterOutputs["budget"]["month"];
export type CampaignTableData = RouterOutputs["campaigns"]["table"];
export type CampaignDetailData = RouterOutputs["campaigns"]["detail"];
export type ChangeData = RouterOutputs["changes"]["list"][number];
export type PostData = RouterOutputs["posts"]["list"][number];
export type WaitingChange = RouterOutputs["changes"]["waiting"][number];
