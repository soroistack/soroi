import { z } from "zod/v4";
import { localeCodeSchema } from "~/features/translations/translations";

export const projectSlugSchema = z
  .string()
  .trim()
  .min(2, "Use at least 2 characters.")
  .max(40)
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Use lower-case letters, digits and dashes.",
  );

export const localeInputSchema = z.object({
  code: localeCodeSchema,
  name: z.string().trim().min(1).max(60),
});

export const createProjectSchema = z
  .object({
    name: z.string().trim().min(1, "Name the project.").max(80),
    slug: projectSlugSchema,
    locales: z.array(localeInputSchema).min(1, "Add at least one language."),
    sourceLocale: localeCodeSchema,
  })
  .refine(
    (input) =>
      input.locales.some((locale) => locale.code === input.sourceLocale),
    {
      message: "The source language must be one of the languages.",
      path: ["sourceLocale"],
    },
  );

// Names for the codes people use most. Others show the code itself.
export const KNOWN_LOCALES: Record<string, string> = {
  et: "Estonian",
  en: "English",
  ru: "Russian",
  lv: "Latvian",
  lt: "Lithuanian",
  fi: "Finnish",
  sv: "Swedish",
  de: "German",
  fr: "French",
  es: "Spanish",
  uk: "Ukrainian",
  pl: "Polish",
};

export function localeName(code: string) {
  return KNOWN_LOCALES[code] ?? code;
}

// "et, en, ru" from the new project form.
export function parseLocaleList(text: string) {
  return [
    ...new Set(
      text
        .split(/[\s,]+/)
        .map((code) => code.trim())
        .filter(Boolean),
    ),
  ].map((code) => ({ code, name: localeName(code) }));
}
