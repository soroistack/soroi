/** A screenshot in both themes. The app imports the files, so their URLs change with their content. */
export type LandingShot = { light: string; dark: string; width: number; height: number };

export type LandingShots = { main: LandingShot; detail: LandingShot };
