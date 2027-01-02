// Soft background and text colour of a person's avatar, light and dark. The same tones as
// `packages/ui` member-tint on the web, as hex: React Native reads no oklch.
const TINTS: Record<
  string,
  { light: [string, string]; dark: [string, string] }
> = {
  rose: {
    light: ["#ffdcde", "#7d353e"],
    dark: ["#512c2f", "#ffc2c5"],
  },
  orange: {
    light: ["#ffe1cc", "#783e0b"],
    dark: ["#4e301b", "#f9c9a9"],
  },
  amber: {
    light: ["#f6e6c7", "#694a00"],
    dark: ["#453513", "#e9d1a0"],
  },
  lime: {
    light: ["#dfeece", "#405a13"],
    dark: ["#303d1d", "#c7dead"],
  },
  green: {
    light: ["#d1f1db", "#0e5f36"],
    dark: ["#1e402b", "#b0e2c0"],
  },
  teal: {
    light: ["#c7f2ee", "#00605c"],
    dark: ["#08413e", "#9ee4de"],
  },
  sky: {
    light: ["#caeeff", "#00587c"],
    dark: ["#133d4f", "#a5defa"],
  },
  indigo: {
    light: ["#dbe8ff", "#384c86"],
    dark: ["#2c3755", "#c0d3ff"],
  },
  violet: {
    light: ["#ece2ff", "#59417e"],
    dark: ["#3c3150", "#dbcafc"],
  },
  pink: {
    light: ["#feddf1", "#733761"],
    dark: ["#4b2c41", "#f5c3e3"],
  },
};

export function memberTint(color: string | null, dark: boolean) {
  const tint = color ? TINTS[color] : undefined;
  return tint ? tint[dark ? "dark" : "light"] : null;
}
