import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type RouterOutputs = inferRouterOutputs<AppRouter>;
export type SocialItemData = RouterOutputs["social"]["waiting"][number];
export type OutgoingItemData = RouterOutputs["social"]["outgoing"][number];
export type SocialRunData = RouterOutputs["social"]["runs"][number];
export type SocialBrandData = RouterOutputs["social"]["brand"];
