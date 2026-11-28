import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type LoadBalancerRow = Outputs["loadBalancers"]["list"][number];
export type LoadBalancerDetailData = Outputs["loadBalancers"]["get"];
export type LoadBalancerService = LoadBalancerDetailData["services"][number];
export type LoadBalancerTarget = LoadBalancerDetailData["targets"][number];
export type LoadBalancerPrices = Outputs["loadBalancers"]["prices"];
