import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

// Types for UI code, so it never imports from server/.
type RouterOutputs = inferRouterOutputs<AppRouter>;
export type SocialItemData = RouterOutputs["social"]["waiting"][number];
export type OutgoingItemData = RouterOutputs["social"]["outgoing"][number];
export type SocialRunData = RouterOutputs["social"]["runs"][number];
export type SocialProfileData = RouterOutputs["social"]["profiles"][number];
