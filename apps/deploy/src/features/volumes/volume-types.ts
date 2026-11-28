import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type VolumesOutput = inferRouterOutputs<AppRouter>["volumes"];

export type VolumeRow = VolumesOutput["list"][number];
export type VolumeDetail = VolumesOutput["get"];
export type AttachTarget = VolumesOutput["attachTargets"][number];
