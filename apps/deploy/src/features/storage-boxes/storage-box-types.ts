import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type StorageBoxRow = Outputs["storageBoxes"]["list"][number];
export type StorageBoxDetailData = Outputs["storageBoxes"]["get"];
export type StorageBoxTypeOption = Outputs["storageBoxes"]["types"][number];
