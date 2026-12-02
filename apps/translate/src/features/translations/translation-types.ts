import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type ProjectView = Outputs["projects"]["get"];
export type SheetData = Outputs["translations"]["sheet"];
export type SheetRowData = SheetData["rows"][number];
export type KeyDetail = NonNullable<Outputs["translations"]["key"]>;
export type HistoryRow = KeyDetail["history"][number];
export type KeyCommentRow = KeyDetail["comments"][number];
export type KeyLocationRow = KeyDetail["locations"][number];
export type ChangeSummary = Outputs["translations"]["changes"][number];
export type ChangeDetail = Outputs["translations"]["change"];
export type BranchSummary = Outputs["branches"]["list"][number];
export type BranchDetail = Outputs["branches"]["get"];

// Pending edits in the sheet, keyed by `cellId(key, locale)`.
export type PendingEdits = ReadonlyMap<
  string,
  { key: string; locale: string; value: string }
>;

export function cellId(key: string, locale: string) {
  return `${key}\u0000${locale}`;
}

export function rowDomId(key: string) {
  return `key-row-${key}`;
}
