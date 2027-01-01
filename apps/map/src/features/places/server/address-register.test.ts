import { describe, expect, it } from "vitest";
import { officialAddress } from "~/features/places/server/address-register";
import { toEstonianGrid } from "~/features/places/server/estonian-grid";

describe("address register", () => {
  it("writes a city address with the postcode before the city", () => {
    expect(
      officialAddress({
        aadresstekst: "Telliskivi tn 60a/1",
        sihtnumber: "10412",
        asustusyksus: "Põhja-Tallinna linnaosa",
        omavalitsus: "Tallinn",
        maakond: "Harju maakond",
      }),
    ).toMatchObject({
      area: "Tallinn",
      postal: "Telliskivi tn 60a/1, 10412 Tallinn",
    });
    expect(
      officialAddress({
        aadresstekst: "Timuti tn 15",
        sihtnumber: "50115",
        asustusyksus: "Tartu linn",
        omavalitsus: "Tartu linn",
        maakond: "Tartu maakond",
      }).postal,
    ).toBe("Timuti tn 15, 50115 Tartu");
  });

  it("keeps the village, parish and county outside towns", () => {
    expect(
      officialAddress({
        aadresstekst: "Aiandi tee 19/1",
        sihtnumber: "74001",
        asustusyksus: "Viimsi alevik",
        omavalitsus: "Viimsi vald",
        maakond: "Harju maakond",
      }).postal,
    ).toBe("Aiandi tee 19/1, Viimsi alevik, Viimsi vald, 74001 Harju maakond");
  });

  it("turns GPS coordinates into the register's grid", () => {
    const { easting, northing } = toEstonianGrid([24.728304, 59.439456]);
    expect(easting).toBeCloseTo(541_324.75, 0);
    expect(northing).toBeCloseTo(6_589_293.59, 0);
  });
});
