import { describe, expect, it } from "vitest";
import { photonPlace } from "~/features/places/server/photon";

const BRUSSELS = {
  city: "Brussels",
  state: "Brussels-Capital",
  country: "Belgium",
};

describe("photon", () => {
  it("names an address by its street and number", () => {
    const place = photonPlace(
      {
        geometry: { coordinates: [4.3541, 50.851] },
        properties: {
          osm_type: "N",
          osm_id: 2329109330,
          osm_key: "place",
          osm_value: "house",
          type: "house",
          housenumber: "20",
          street: "Rue Neuve",
          postcode: "1000",
          ...BRUSSELS,
        },
      },
      [4.3541, 50.85],
    );
    expect(place).toMatchObject({
      id: "n2329109330",
      name: "Rue Neuve 20",
      kind: "address",
      address: "Rue Neuve 20",
      area: "Brussels, Belgium",
      postal: "Rue Neuve 20, 1000 Brussels, Belgium",
      position: [4.3541, 50.851],
    });
    expect(place.distance).toBeCloseTo(111, -1);
  });

  it("calls a road a street and leaves the city out of a city's own area", () => {
    const street = photonPlace({
      geometry: { coordinates: [4.35, 50.85] },
      properties: {
        osm_type: "W",
        osm_id: 1,
        osm_key: "highway",
        osm_value: "residential",
        name: "Rue Neuve",
        ...BRUSSELS,
      },
    });
    expect(street).toMatchObject({ kind: "street", area: "Brussels, Belgium" });

    const city = photonPlace({
      geometry: { coordinates: [4.35, 50.85] },
      properties: {
        osm_type: "R",
        osm_id: 2,
        osm_key: "place",
        osm_value: "city",
        name: "Brussels",
        country: "Belgium",
      },
    });
    expect(city).toMatchObject({ id: "r2", kind: "city", area: "Belgium" });
  });
});
