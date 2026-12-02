import type { LandingShots } from "@soroi/ui";

import detail from "./shots/detail.webp";
import main from "./shots/main.webp";

// Deploy has one theme, so both sides show the same file.
export const landingShots: LandingShots = {
  main: { light: main, dark: main, width: 1600, height: 1000 },
  detail: { light: detail, dark: detail, width: 1600, height: 1000 },
};
