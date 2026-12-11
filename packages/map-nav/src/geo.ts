export type LngLat = [lng: number, lat: number];

const EARTH_RADIUS = 6_371_008.8;
const RAD = Math.PI / 180;

export function distance(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLng = (b[0] - a[0]) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing from a to b in degrees, 0 = north, clockwise. */
export function bearing(a: LngLat, b: LngLat): number {
  const lat1 = a[1] * RAD;
  const lat2 = b[1] * RAD;
  const dLng = (b[0] - a[0]) * RAD;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** The smallest angle between two bearings, 0 to 180. */
export function bearingDelta(a: number, b: number): number {
  const delta = Math.abs(a - b) % 360;
  return delta > 180 ? 360 - delta : delta;
}

export function interpolate(a: LngLat, b: LngLat, t: number): LngLat {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * The point on segment a-b closest to p, as the fraction t along the segment.
 * Uses a local flat projection, which is exact enough for segments under a few kilometres.
 */
export function projectOnSegment(p: LngLat, a: LngLat, b: LngLat) {
  const scaleX = Math.cos(p[1] * RAD);
  const ax = a[0] * scaleX;
  const bx = b[0] * scaleX;
  const px = p[0] * scaleX;
  const dx = bx - ax;
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0
      ? 0
      : Math.max(
          0,
          Math.min(1, ((px - ax) * dx + (p[1] - a[1]) * dy) / lengthSq),
        );
  const point = interpolate(a, b, t);
  return { t, point, distance: distance(p, point) };
}

/** Running distance in metres from the first coordinate to each coordinate. */
export function cumulativeDistances(line: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < line.length; i++) {
    out.push(out[i - 1]! + distance(line[i - 1]!, line[i]!));
  }
  return out;
}

/** The point at `along` metres from the start of the line. */
export function pointAlong(
  line: LngLat[],
  cumulative: number[],
  along: number,
) {
  const total = cumulative[cumulative.length - 1] ?? 0;
  const target = Math.max(0, Math.min(total, along));
  let i = 1;
  while (i < cumulative.length - 1 && cumulative[i]! < target) i++;
  const start = cumulative[i - 1] ?? 0;
  const length = (cumulative[i] ?? start) - start;
  const a = line[i - 1] ?? line[0]!;
  const b = line[i] ?? a;
  const t = length === 0 ? 0 : (target - start) / length;
  return { point: interpolate(a, b, t), heading: bearing(a, b), index: i - 1 };
}
