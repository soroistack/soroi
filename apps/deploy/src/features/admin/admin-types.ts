import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type AdminOutputs = inferRouterOutputs<AppRouter>["admin"];

export type ProjectRow = AdminOutputs["projects"]["list"][number];
export type ProjectDetail = AdminOutputs["projects"]["get"];
export type WorkspaceRow = AdminOutputs["workspaces"]["list"][number];
export type PlatformOverview = AdminOutputs["overview"];
export type WorkspaceTableRow = AdminOutputs["workspaceTable"]["rows"][number];
export type PlatformAuditEvent = AdminOutputs["activity"]["items"][number];
export type BackupBoxRow = AdminOutputs["backupBoxes"][number];
