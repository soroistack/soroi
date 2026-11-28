import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type IpListData = Outputs["ips"]["list"];
export type PrimaryIpRow = IpListData["primary"][number];
export type FloatingIpRow = IpListData["floating"][number];
export type IpServer = IpListData["servers"][number];
export type IpPrices = Outputs["ips"]["prices"];
export type IpKind = "primary" | "floating";
export type IpRow = (PrimaryIpRow | FloatingIpRow) & { kind: IpKind };
