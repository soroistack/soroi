import { describe, expect, it } from "vitest";
import {
  isEuVatId,
  normalizeVatId,
  setBusinessDetailsInput,
} from "~/features/billing/billing";

describe("EU VAT IDs", () => {
  it("normalizes case, spaces, dots and dashes, and GR to EL", () => {
    expect(normalizeVatId(" de 123.456-789 ")).toBe("DE123456789");
    expect(normalizeVatId("gr123456789")).toBe("EL123456789");
    expect(normalizeVatId("NL 8597.67.890.B01")).toBe("NL859767890B01");
  });

  it("accepts EU and XI prefixes with 2 to 13 characters", () => {
    for (const id of [
      "DE123456789",
      "EE100931558",
      "EL123456789",
      "XI123456789",
      "FRAB123456789",
      "AT12",
    ]) {
      expect(isEuVatId(id)).toBe(true);
    }
    for (const id of [
      "GB123456789",
      "US123456789",
      "DE1",
      "DE12345678901234",
      "123456789",
      "",
    ]) {
      expect(isEuVatId(id)).toBe(false);
    }
  });

  it("parses the form: trims, normalizes and turns empty fields into null", () => {
    expect(
      setBusinessDetailsInput.parse({
        companyName: "  Acme GmbH ",
        vatId: "de 123 456 789",
      }),
    ).toEqual({ companyName: "Acme GmbH", vatId: "DE123456789" });
    expect(
      setBusinessDetailsInput.parse({ companyName: "   ", vatId: " " }),
    ).toEqual({ companyName: null, vatId: null });
  });

  it("refuses a VAT ID without an EU prefix and a name over 200 characters", () => {
    expect(
      setBusinessDetailsInput.safeParse({ companyName: "", vatId: "GB123" })
        .success,
    ).toBe(false);
    expect(
      setBusinessDetailsInput.safeParse({
        companyName: "a".repeat(201),
        vatId: "",
      }).success,
    ).toBe(false);
  });
});
