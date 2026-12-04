import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export type GroupData = inferRouterOutputs<AppRouter>["entries"]["group"];
export type EntryData = GroupData["entries"][number];
export type PersonData = GroupData["people"][number];
export type TransferData = GroupData["plan"][number];
