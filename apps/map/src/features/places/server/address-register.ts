import type { PlaceResult } from "~/features/places/place-result";
import { toEstonianGrid } from "~/features/places/server/estonian-grid";
import { env } from "~/platform/env";

const GAZETTEER = "https://inaadress.maaamet.ee/inaadress/gazetteer";
const TIMEOUT_MS = 2500;

export type RegisterAddress = {
  aadresstekst: string;
  sihtnumber: string;
  asustusyksus: string;
  omavalitsus: string;
  maakond: string;
};

export type OfficialAddress = Required<
  Pick<PlaceResult, "name" | "address" | "area" | "postal">
>;

export function officialAddress(found: RegisterAddress): OfficialAddress {
  const street = found.aadresstekst;
  const settlement = found.asustusyksus || found.omavalitsus;
  const town = settlement.endsWith(" linn")
    ? settlement
    : settlement.endsWith(" linnaosa")
      ? found.omavalitsus
      : null;
  if (town) {
    const area = town.replace(/ linn$/, "");
    return {
      name: street,
      address: street,
      area,
      postal: `${street}, ${found.sihtnumber} ${area}`,
    };
  }
  const area = `${settlement}, ${found.omavalitsus}`;
  return {
    name: street,
    address: street,
    area,
    postal: `${street}, ${area}, ${found.sihtnumber} ${found.maakond}`,
  };
}

function inEstonia([lng, lat]: [number, number]) {
  return lng > 21.7 && lng < 28.3 && lat > 57.5 && lat < 59.9;
}

export async function addressAt(
  position: [number, number],
): Promise<OfficialAddress | null> {
  if (!inEstonia(position)) return null;
  const { easting, northing } = toEstonianGrid(position);
  const url = new URL(GAZETTEER);
  url.search = new URLSearchParams({
    x: easting.toFixed(2),
    y: northing.toFixed(2),
    features: "EHITISHOONE,KATASTRIYKSUS",
  }).toString();
  try {
    const response = await fetch(url, {
      headers: { "user-agent": env.MAP_USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`In-ADS ${response.status}`);
    const body = (await response.json()) as { addresses?: RegisterAddress[] };
    const found = body.addresses?.find((a) => a.aadresstekst && a.sihtnumber);
    return found ? officialAddress(found) : null;
  } catch (error) {
    console.warn("Address register failed:", error);
    return null;
  }
}
