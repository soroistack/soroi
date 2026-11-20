import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type ServersOutput = inferRouterOutputs<AppRouter>["servers"];

export type ServerListRow = ServersOutput["list"][number];
export type ServerDetailData = ServersOutput["get"];
export type CreateOptionsData = ServersOutput["createOptions"];
export type ServerTypeOption = CreateOptionsData["serverTypes"][number];
export type LinkableNetwork = CreateOptionsData["networks"][number];
export type LinkableFirewall = CreateOptionsData["firewalls"][number];
export type LinkableVolume = CreateOptionsData["volumes"][number];
export type LinkablePlacementGroup =
  CreateOptionsData["placementGroups"][number];
export type BootSnapshot = CreateOptionsData["snapshots"][number];
export type StockWaitRow = ServersOutput["stockWaits"][number];
