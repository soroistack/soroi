import type { ColorId } from "~/features/api/types";

// The hues of @soroi/suite memberColors. A calendar's colour id picks one.
const HUES: Record<ColorId, number> = {
  rose: 15,
  orange: 55,
  amber: 85,
  lime: 128,
  green: 155,
  teal: 190,
  sky: 230,
  indigo: 268,
  violet: 300,
  pink: 340,
};

// Red, as on printed calendars, and the Notes accent: the same hues as on the web.
export const HOLIDAY_HUE = 25;
export const NOTES_HUE = 155;

export function hueOf(color: ColorId) {
  return HUES[color] ?? 230;
}

function srgb(linear: number) {
  const v = Math.min(1, Math.max(0, linear));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
}

/** OKLCH to "#rrggbb". React Native has no oklch(), so the web's values are converted here. */
export function oklch(l: number, c: number, hue: number) {
  const h = (hue * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  return `#${rgb
    .map((v) =>
      Math.round(srgb(v) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export type HueColors = { fill: string; ink: string; dot: string };

// The lightness of apps/calendar styles.css (--event-bg-l, --event-fg-l, --event-edge-l) per mode.
export function hueColors(hue: number, dark: boolean): HueColors {
  return dark
    ? {
        fill: oklch(0.33, 0.07, hue),
        ink: oklch(0.93, 0.06, hue),
        dot: oklch(0.75, 0.15, hue),
      }
    : {
        fill: oklch(0.93, 0.05, hue),
        ink: oklch(0.32, 0.06, hue),
        dot: oklch(0.6, 0.15, hue),
      };
}
