import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Prices = NonNullable<
  inferRouterOutputs<AppRouter>["costs"]["overview"]["prices"]
>;

export type ServerCostView = Prices["servers"][number];
export type OtherCostView = Prices["others"][number];
