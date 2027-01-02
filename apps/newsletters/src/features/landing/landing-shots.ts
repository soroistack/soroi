import type { LandingShot } from "@soroi/ui";

import appDark from "./shots/app-dark.webp";
import appLight from "./shots/app-light.webp";
import resultsDark from "./shots/results-dark.webp";
import resultsLight from "./shots/results-light.webp";
import resultsPhoneDark from "./shots/results-phone-dark.webp";
import resultsPhoneLight from "./shots/results-phone-light.webp";

const WIDE = { width: 1920, height: 1200 };

export const landingShots: Record<"main" | "results" | "phone", LandingShot> = {
  main: { light: appLight, dark: appDark, ...WIDE },
  results: { light: resultsLight, dark: resultsDark, ...WIDE },
  phone: {
    light: resultsPhoneLight,
    dark: resultsPhoneDark,
    width: 780,
    height: 1520,
  },
};
