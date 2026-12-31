import type { LandingShot } from "@soroi/ui";

import appDark from "./shots/app-dark.webp";
import appLight from "./shots/app-light.webp";
import appPhoneDark from "./shots/app-phone-dark.webp";
import appPhoneLight from "./shots/app-phone-light.webp";

export const landingShots: { main: LandingShot; phone: LandingShot } = {
  main: { light: appLight, dark: appDark, width: 1920, height: 1200 },
  phone: { light: appPhoneLight, dark: appPhoneDark, width: 780, height: 1520 },
};
