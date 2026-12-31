import { z } from "zod/v4";

// Public pages live at the top level, next to the app's own pages and files.
const RESERVED = new Set([
  "about",
  "account",
  "admin",
  "api",
  "assets",
  "auth",
  "desktop",
  "docs",
  "help",
  "login",
  "logout",
  "mcp",
  "new",
  "projects",
  "settings",
  "signin",
  "signup",
  "soroi",
  "static",
  "status",
]);

const MAX_LENGTH = 60;

export const addressSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Use at least 3 characters")
  .max(MAX_LENGTH)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Use small letters, numbers and single hyphens",
  )
  .refine((value) => !RESERVED.has(value), "This address is taken");

/** A first address from the name of the API: "Kohvik API" becomes "kohvik-api". */
export function suggestAddress(name: string) {
  const base = name
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .slice(0, MAX_LENGTH - 5)
    .replaceAll(/^-+|-+$/g, "");
  return addressSchema.safeParse(base).success ? base : `${base || "my"}-api`;
}
