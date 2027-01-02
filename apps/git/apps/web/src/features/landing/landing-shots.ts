import type { LandingShot } from "@soroi/ui";

import mainDark from "./shots/main-dark.webp";
import mainLight from "./shots/main-light.webp";
import phoneDark from "./shots/phone-dark.webp";
import phoneLight from "./shots/phone-light.webp";

export const landingShots: { main: LandingShot; phone: LandingShot } = {
  main: { light: mainLight, dark: mainDark, width: 1920, height: 1200 },
  phone: { light: phoneLight, dark: phoneDark, width: 780, height: 1520 },
};
