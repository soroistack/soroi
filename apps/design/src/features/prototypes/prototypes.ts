import { z } from "zod/v4";

export const SHARE_ACCESS = ["view", "edit"] as const;
export type ShareAccess = (typeof SHARE_ACCESS)[number];

// What a person may do with one prototype. "owner" = a member of the prototype's workspace.
export type Access = "owner" | ShareAccess;

// An option without its HTML, as lists show it.
export type OptionSummary = {
  id: string;
  prototypeId: string;
  name: string;
  note: string;
  position: number;
  version: number;
  updatedVia: string | null;
  updatedAt: Date;
};

export function canEdit(access: Access) {
  return access !== "view";
}

// Big enough for a long landing page with inline SVG, small enough to keep pages fast.
export const MAX_HTML_BYTES = 600_000;
export const MAX_OPTIONS = 12;

export const titleSchema = z.string().trim().min(1).max(120);
export const briefSchema = z.string().trim().max(4000);
export const optionNameSchema = z.string().trim().min(1).max(60);
export const noteSchema = z.string().trim().max(500);
export const htmlSchema = z
  .string()
  .min(1)
  .refine((html) => new TextEncoder().encode(html).length <= MAX_HTML_BYTES, {
    message: `The HTML is over ${MAX_HTML_BYTES / 1000} KB.`,
  });

export const createPrototypeSchema = z.object({
  title: titleSchema,
  brief: briefSchema.default(""),
});

// The screen widths a person can switch between. Options are built for desktop first.
export const VIEWPORTS = [
  { id: "desktop", label: "Desktop", width: 1440 },
  { id: "laptop", label: "Laptop", width: 1180 },
  { id: "tablet", label: "Tablet", width: 768 },
  { id: "phone", label: "Phone", width: 390 },
] as const;
export type ViewportId = (typeof VIEWPORTS)[number]["id"];

export function viewportWidth(id: ViewportId) {
  return VIEWPORTS.find((item) => item.id === id)?.width ?? 1440;
}

// Option names an agent gets when it does not pick its own: A, B, C ...
export function nextOptionName(taken: string[]) {
  for (let code = 65; code < 91; code += 1) {
    const name = `Option ${String.fromCharCode(code)}`;
    if (!taken.includes(name)) return name;
  }
  return `Option ${taken.length + 1}`;
}

export function fileNameOf(prototypeTitle: string, optionName: string) {
  const slug = `${prototypeTitle} ${optionName}`
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "prototype"}.html`;
}
