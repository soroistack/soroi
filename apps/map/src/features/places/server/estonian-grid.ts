const A = 6_378_137;
const F = 1 / 298.257222101;
const E = Math.sqrt(2 * F - F * F);
const rad = (degrees: number) => (degrees * Math.PI) / 180;

const ORIGIN_LAT = rad(57.5175539305556);
const ORIGIN_LNG = rad(24);
const PARALLELS = [rad(58), rad(59 + 1 / 3)] as const;
const FALSE_EASTING = 500_000;
const FALSE_NORTHING = 6_375_000;

const m = (lat: number) =>
  Math.cos(lat) / Math.sqrt(1 - (E * Math.sin(lat)) ** 2);
const t = (lat: number) =>
  Math.tan(Math.PI / 4 - lat / 2) /
  ((1 - E * Math.sin(lat)) / (1 + E * Math.sin(lat))) ** (E / 2);

const N =
  Math.log(m(PARALLELS[0]) / m(PARALLELS[1])) /
  Math.log(t(PARALLELS[0]) / t(PARALLELS[1]));
const SCALE = (A * m(PARALLELS[0])) / (N * t(PARALLELS[0]) ** N);
const ORIGIN_RADIUS = SCALE * t(ORIGIN_LAT) ** N;

export function toEstonianGrid([lng, lat]: [number, number]) {
  const radius = SCALE * t(rad(lat)) ** N;
  const angle = N * (rad(lng) - ORIGIN_LNG);
  return {
    easting: FALSE_EASTING + radius * Math.sin(angle),
    northing: FALSE_NORTHING + ORIGIN_RADIUS - radius * Math.cos(angle),
  };
}
