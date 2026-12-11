import type { LandingShots } from "@soroi/ui";

import detailDark from "./shots/detail-dark.webp";
import detailLight from "./shots/detail-light.webp";
import mainDark from "./shots/main-dark.webp";
import mainLight from "./shots/main-light.webp";

export const landingShots: LandingShots = {
  main: { light: mainLight, dark: mainDark, width: 1600, height: 1000 },
  detail: { light: detailLight, dark: detailDark, width: 1600, height: 1000 },
};
