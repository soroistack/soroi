// Small waves of a quiet site, as parts of the height.
const WAVES = [
  0.14, 0.3, 0.2, 0.4, 0.28, 0.12, 0.24, 0.42, 0.18, 0.1, 0.34, 0.2,
];
const STEP = 60;
// A step this close to the corner would only make a spike.
const CORNER = 30;

// The top edge of a sheet as the line of a site: quiet days, and one jump at `peak`.
export function areaLine(
  width: number,
  height: number,
  peak: number,
  seed: number,
) {
  const y = (part: number) => Math.round((1 - part) * height);
  const wave = (i: number) =>
    WAVES[(((i + seed) % WAVES.length) + WAVES.length) % WAVES.length] ?? 0;
  const points: [number, number][] = [[peak, 0]];
  for (let i = 1; peak - i * STEP > CORNER; i++)
    points.unshift([peak - i * STEP, y(wave(-i))]);
  for (let i = 1; peak + i * STEP < width - CORNER; i++)
    points.push([peak + i * STEP, y(i === 1 ? 0.45 : wave(i))]);
  points.unshift([0, y(wave(-50))]);
  points.push([width, y(wave(50))]);
  return points.map(([x, py], i) => `${i ? "L" : "M"}${x} ${py}`).join("");
}
