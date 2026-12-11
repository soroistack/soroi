const LABELS: Record<string, string> = {
  city: "City",
  town: "Town",
  village: "Village",
  suburb: "District",
  quarter: "District",
  neighbourhood: "Neighbourhood",
  hamlet: "Hamlet",
  street: "Street",
  address: "Address",
  point: "Dropped pin",
  fuel: "Petrol station",
  supermarket: "Supermarket",
  convenience: "Shop",
  fast_food: "Fast food",
  pharmacy: "Pharmacy",
  bus_station: "Bus station",
  station: "Station",
  aerodrome: "Airport",
  ferry_terminal: "Ferry terminal",
  doityourself: "Hardware store",
  car_repair: "Car repair",
  car_wash: "Car wash",
  charging_station: "EV charging",
};

export function kindLabel(kind: string): string {
  const label = LABELS[kind] ?? kind.replaceAll("_", " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}
