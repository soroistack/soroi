import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export type BackupBoxListRow =
  inferRouterOutputs<AppRouter>["backupBoxes"]["list"]["boxes"][number];
