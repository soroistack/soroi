import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export type PulledVault =
  inferRouterOutputs<AppRouter>["e2e"]["sync"]["pull"]["vaults"][number];
export type PulledItem = PulledVault["items"][number];
