import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type Item = Outputs["nodes"]["folder"]["items"][number];
export type Role = Outputs["nodes"]["folder"]["role"];
export type Crumb = Outputs["nodes"]["folder"]["crumbs"][number];
export type LinkedItem = Outputs["nodes"]["linked"]["items"][number];

/** Where a list lives: the signed-in app, or a share link without an account. */
export type ListMode = { kind: "member" } | { kind: "link"; token: string };

export function canEdit(role: Role) {
  return role === "edit" || role === "owner";
}

// The drag data of a row, so a drop on a folder can tell a moved row from files of the computer.
export const NODE_DRAG_TYPE = "application/x-soroi-files-node";
