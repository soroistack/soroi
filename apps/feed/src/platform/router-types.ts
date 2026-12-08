import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

// The UI's types come from the router outputs, so UI code never imports from server/.
type Outputs = inferRouterOutputs<AppRouter>;

export type FeedPage = Outputs["posts"]["feed"];
export type FeedPost = FeedPage["posts"][number];
export type FeedLink = NonNullable<FeedPost["link"]>;
export type LinkCardData = Outputs["links"]["preview"];
export type GroupSummary = Outputs["groups"]["list"][number];
export type GroupDetail = Outputs["groups"]["get"];
export type KnownPerson = Outputs["groups"]["people"][number];
