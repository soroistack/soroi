import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type AppDetailData = Outputs["apps"]["get"];
export type AppDeploymentPage = Outputs["apps"]["deployments"];
export type CiTokensData = Outputs["apps"]["ciTokens"];
