import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export type RouterOutputs = inferRouterOutputs<AppRouter>;
export type MediaDetail = RouterOutputs["media"]["get"];
export type AlbumDetail = RouterOutputs["albums"]["get"];
export type ShareLevel = RouterOutputs["albums"]["sharing"][number]["level"];
export type AlbumCard = RouterOutputs["albums"]["list"]["own"][number];
export type Memory = RouterOutputs["media"]["memories"][number];
export type PlacedItem = RouterOutputs["media"]["places"][number];
