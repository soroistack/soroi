import { z } from "zod/v4";
import { FONT_IDS } from "~/features/designs/spec";

// A design language is what every post of a brand shares: colors, fonts, corners, footer and voice.
// It applies when a post renders, so a change restyles all its posts.

const hex = z.string().regex(/^#[0-9a-f]{6}$/i, "Use a #rrggbb color.");

export const languageColorsSchema = z.object({
  background: hex,
  // The card of the card layout.
  surface: hex,
  ink: hex,
  muted: hex,
  accent: hex,
  accentInk: hex,
});

export const languageInputSchema = z.object({
  name: z.string().trim().min(1, "Name the design language.").max(60),
  colors: languageColorsSchema,
  headlineFont: z.enum(FONT_IDS),
  bodyFont: z.enum(FONT_IDS),
  // Corner radius of cards and buttons, in px at 1080 px width.
  radius: z.number().int().min(0).max(60),
  // Closing line on every post, e.g. the website and phone.
  footer: z.string().trim().max(120),
  // For the AI: who speaks and how.
  voice: z.string().trim().max(1000),
  // For the AI: what every post must or must not do.
  rules: z.string().trim().max(2000),
});

export type LanguageInput = z.infer<typeof languageInputSchema>;
export type LanguageColors = LanguageInput["colors"];
export type Language = LanguageInput & { id: string };

export const NEW_LANGUAGE: LanguageInput = {
  name: "New design language",
  colors: {
    background: "#f3efe8",
    surface: "#fbfaf8",
    ink: "#1a1816",
    muted: "#5b544d",
    accent: "#e8462e",
    accentInk: "#ffffff",
  },
  headlineFont: "bricolage",
  bodyFont: "instrument",
  radius: 24,
  footer: "",
  voice: "",
  rules: "",
};
