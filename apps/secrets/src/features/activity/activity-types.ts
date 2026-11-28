import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export type ActivityEntry =
  inferRouterOutputs<AppRouter>["activity"]["list"]["rows"][number];
