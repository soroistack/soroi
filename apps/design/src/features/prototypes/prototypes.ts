import { z } from "zod/v4";

// In the code a board is still a "prototype" and a screen an "option": the tables kept their names.

export const SHARE_ACCESS = ["view", "edit"] as const;
export type ShareAccess = (typeof SHARE_ACCESS)[number];

// What a person may do with one board. "owner" = a member of the board's workspace.
export type Access = "owner" | ShareAccess;

// A screen without its code, as the board shows it.
export type ScreenSummary = {
  id: string;
  prototypeId: string;
  name: string;
  note: string;
  section: string;
  width: number;
  height: number | null;
  position: number;
  version: number;
  updatedVia: string | null;
  updatedAt: Date;
};

export function canEdit(access: Access) {
  return access !== "view";
}

export const MAX_CODE_BYTES = 200_000;
export const MAX_STYLES_BYTES = 50_000;
export const MAX_SCREENS = 24;
export const MAX_COMPONENTS = 60;

function maxBytes(limit: number) {
  return (text: string) => new TextEncoder().encode(text).length <= limit;
}

export const titleSchema = z.string().trim().min(1).max(120);
export const briefSchema = z.string().trim().max(4000);
export const noteSchema = z.string().trim().max(500);
export const sectionSchema = z.string().trim().max(60);
export const screenNameSchema = z.string().trim().min(1).max(60);
export const componentNameSchema = z
  .string()
  .regex(
    /^[A-Za-z][A-Za-z0-9_-]{0,59}$/,
    "Use a file name without extension, like Button or PriceCard.",
  );
export const codeSchema = z
  .string()
  .min(1)
  .refine(maxBytes(MAX_CODE_BYTES), {
    message: `The code is over ${MAX_CODE_BYTES / 1000} KB.`,
  });
export const stylesSchema = z.string().refine(maxBytes(MAX_STYLES_BYTES), {
  message: `The styles are over ${MAX_STYLES_BYTES / 1000} KB.`,
});
export const widthSchema = z.number().int().min(240).max(2560);
export const heightSchema = z.number().int().min(160).max(8000);

// Screens without a fixed height grow to their content, up to this.
export const MAX_AUTO_HEIGHT = 8000;

// Old screens are whole HTML files. New ones are React modules.
export function isHtmlDocument(code: string) {
  return /^\s*</.test(code);
}
