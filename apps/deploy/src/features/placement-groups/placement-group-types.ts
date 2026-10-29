import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export type PlacementGroupRow =
  inferRouterOutputs<AppRouter>["placementGroups"]["list"][number];
