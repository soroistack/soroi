// Hetzner Cloud locations. Coordinates place them on the globe. Availability per server type comes from the API.
export const LOCATIONS = [
  {
    code: "fsn1",
    city: "Falkenstein",
    country: "DE",
    networkZone: "eu-central",
    lat: 50.47,
    lng: 12.37,
  },
  {
    code: "nbg1",
    city: "Nuremberg",
    country: "DE",
    networkZone: "eu-central",
    lat: 49.45,
    lng: 11.08,
  },
  {
    code: "hel1",
    city: "Helsinki",
    country: "FI",
    networkZone: "eu-central",
    lat: 60.17,
    lng: 24.94,
  },
  {
    code: "ash",
    city: "Ashburn, VA",
    country: "US",
    networkZone: "us-east",
    lat: 39.04,
    lng: -77.49,
  },
  {
    code: "hil",
    city: "Hillsboro, OR",
    country: "US",
    networkZone: "us-west",
    lat: 45.52,
    lng: -122.99,
  },
  {
    code: "sin",
    city: "Singapore",
    country: "SG",
    networkZone: "ap-southeast",
    lat: 1.35,
    lng: 103.82,
  },
] as const;

export type Location = (typeof LOCATIONS)[number];
export type LocationCode = Location["code"];

export const LOCATION_CODES = LOCATIONS.map((location) => location.code) as [
  LocationCode,
  ...LocationCode[],
];

export function findLocation(code: string) {
  return LOCATIONS.find((location) => location.code === code) ?? null;
}
