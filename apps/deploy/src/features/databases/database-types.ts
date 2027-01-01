import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>["databases"];

export type DatabaseListRow = Outputs["list"][number];
export type DatabaseDetailData = Outputs["get"];
export type DatabaseCreateOptions = Outputs["options"];
export type BackupListRow = Outputs["backups"]["backups"][number];
export type TestRestoreRow = Outputs["testRestores"][number];
export type ConnectionInfo = Outputs["connectionInfo"];
export type RevealedCredentials = Outputs["revealCredentials"];
