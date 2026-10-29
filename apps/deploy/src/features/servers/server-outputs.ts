import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type ServersOutput = inferRouterOutputs<AppRouter>["servers"];

export type ServerListRow = ServersOutput["list"][number];
export type ServerDetailData = ServersOutput["get"];
export type CreateOptionsData = ServersOutput["createOptions"];
export type ServerTypeOption = CreateOptionsData["serverTypes"][number];
export type PlannedChange = ServersOutput["plan"]["plan"];
