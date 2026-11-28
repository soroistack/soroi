import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type IssueListItem = Outputs["issues"]["list"]["issues"][number];
export type IssueDetailData = Outputs["issues"]["get"];
export type IssueData = IssueDetailData["issue"];
export type EventData = IssueDetailData["event"];
