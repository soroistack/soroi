// WCAG 2 contrast. Post text must stay readable on any color the AI picks.

function channel(value: number) {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string) {
  const n = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) +
    0.7152 * channel((n >> 8) & 255) +
    0.0722 * channel(n & 255)
  );
}

export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

// Large display text needs 3:1. Below that the text color switches to near-black or near-white.
export function readableOn(ink: string, backgrounds: string[]) {
  const worst = (candidate: string) =>
    Math.min(...backgrounds.map((bg) => contrast(candidate, bg)));
  if (worst(ink) >= 3) return ink;
  return worst("#ffffff") >= worst("#111111") ? "#ffffff" : "#111111";
}
