import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>["payments"];

export type MineData = Outputs["mine"];
export type MethodData = MineData["methods"][number];
export type DetailsData = Outputs["details"];
