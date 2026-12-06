import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export type ActivityPage = inferRouterOutputs<AppRouter>["activity"]["list"];
export type ActivityItemData = ActivityPage["items"][number];
