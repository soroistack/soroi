import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export type SshKeyRow =
  inferRouterOutputs<AppRouter>["sshKeys"]["list"][number];
