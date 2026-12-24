import type { LandingShot } from "@soroi/ui";

import appPhone from "./shots/app-phone.webp";
import app from "./shots/app.webp";

// Deploy has one theme, so both sides show the same file.
export const landingShots: { main: LandingShot; phone: LandingShot } = {
  main: { light: app, dark: app, width: 1920, height: 1200 },
  phone: { light: appPhone, dark: appPhone, width: 780, height: 1520 },
};
