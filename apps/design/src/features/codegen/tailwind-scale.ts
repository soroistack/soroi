// Maps design values to native Tailwind v4 classes. Values snap to the nearest step,
// so the output never needs arbitrary values like w-[156px].

// Tailwind v4 spacing is n * 0.25rem for any n in steps of 0.25. Kata snaps to 2px steps.
export function spacingStep(px: number) {
  const step = Math.round((px / 4) * 2) / 2;
  return Number.isInteger(step) ? String(step) : step.toFixed(1);
}

export function spacingClass(prefix: string, px: number) {
  if (px < 0) return `-${prefix}-${spacingStep(-px)}`;
  return `${prefix}-${spacingStep(px)}`;
}

function nearest<T>(value: number, steps: [number, T][]) {
  let best = steps[0]!;
  for (const step of steps) {
    if (Math.abs(step[0] - value) < Math.abs(best[0] - value)) best = step;
  }
  return best[1];
}

export function radiusClass(px: number, width: number, height: number) {
  if (px <= 0) return null;
  if (px >= Math.min(width, height) / 2 && Math.min(width, height) > 0)
    return "rounded-full";
  return nearest(px, [
    [2, "rounded-xs"],
    [4, "rounded-sm"],
    [6, "rounded-md"],
    [8, "rounded-lg"],
    [12, "rounded-xl"],
    [16, "rounded-2xl"],
    [24, "rounded-3xl"],
    [32, "rounded-4xl"],
  ]);
}

export function fontSizeClass(px: number) {
  return nearest(px, [
    [12, "text-xs"],
    [14, "text-sm"],
    [16, "text-base"],
    [18, "text-lg"],
    [20, "text-xl"],
    [24, "text-2xl"],
    [30, "text-3xl"],
    [36, "text-4xl"],
    [48, "text-5xl"],
    [60, "text-6xl"],
    [72, "text-7xl"],
    [96, "text-8xl"],
    [128, "text-9xl"],
  ]);
}

export function fontWeightClass(weight: number) {
  return nearest(weight, [
    [100, "font-thin"],
    [200, "font-extralight"],
    [300, "font-light"],
    [400, "font-normal"],
    [500, "font-medium"],
    [600, "font-semibold"],
    [700, "font-bold"],
    [800, "font-extrabold"],
    [900, "font-black"],
  ]);
}

export function leadingClass(multiple: number) {
  return nearest(multiple, [
    [1, "leading-none"],
    [1.25, "leading-tight"],
    [1.375, "leading-snug"],
    [1.5, "leading-normal"],
    [1.625, "leading-relaxed"],
    [2, "leading-loose"],
  ]);
}

export function trackingClass(em: number) {
  return nearest(em, [
    [-0.05, "tracking-tighter"],
    [-0.025, "tracking-tight"],
    [0, "tracking-normal"],
    [0.025, "tracking-wide"],
    [0.05, "tracking-wider"],
    [0.1, "tracking-widest"],
  ]);
}

export function borderWidthClass(px: number) {
  return nearest(px, [
    [1, "border"],
    [2, "border-2"],
    [4, "border-4"],
    [8, "border-8"],
  ]);
}

export function opacityClass(value: number) {
  return `opacity-${Math.round(value * 20) * 5}`;
}

export function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
