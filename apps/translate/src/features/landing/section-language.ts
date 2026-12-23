import type { DemoLocale } from "~/features/landing/demo-project";
import { createContext } from "react";

// The key of a section and the language it is read in. Its demo follows the language.
export const SectionLanguage = createContext<{
  sheetKey: string;
  locale: DemoLocale;
  // Null for a section that is only in English.
  onPick: ((locale: DemoLocale) => void) | null;
}>({ sheetKey: "", locale: "en", onPick: null });
