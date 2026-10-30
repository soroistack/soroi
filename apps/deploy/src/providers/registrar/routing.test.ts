import { describe, expect, it } from "vitest";
import { decimalToMinor, tldOf } from "~/providers/registrar/capabilities";
import { registrarFor } from "~/providers/registrar/routing";

describe("registrar routing", () => {
  it("sends .ee and .fi to INWX and everything else to Porkbun", () => {
    expect(registrarFor("ee")).toBe("inwx");
    expect(registrarFor(".FI")).toBe("inwx");
    for (const tld of [
      "com",
      "dev",
      "app",
      "io",
      "ai",
      "co",
      "net",
      "org",
      "eu",
    ]) {
      expect(registrarFor(tld), tld).toBe("porkbun");
    }
  });

  it("prefers Porkbun where both sell a TLD", () => {
    const catalogs = {
      porkbun: new Set(["com", "de"]),
      inwx: new Set(["com", "de", "ee", "lv"]),
    };
    expect(registrarFor("de", catalogs)).toBe("porkbun");
    expect(registrarFor("com", catalogs)).toBe("porkbun");
  });

  it("sends TLDs only INWX sells to INWX and refuses TLDs neither sells", () => {
    const catalogs = {
      porkbun: new Set(["com"]),
      inwx: new Set(["lv"]),
    };
    expect(registrarFor("lv", catalogs)).toBe("inwx");
    expect(registrarFor("ee", catalogs)).toBe("inwx");
    expect(registrarFor("zz", catalogs)).toBeNull();
  });

  it("parses TLDs and price strings", () => {
    expect(tldOf("Combobulator.APP.")).toBe("app");
    expect(decimalToMinor("9.73")).toBe(973);
    expect(decimalToMinor("10")).toBe(1000);
    expect(decimalToMinor("10.5")).toBe(1050);
    expect(decimalToMinor(11.9)).toBe(1190);
    expect(() => decimalToMinor("abc")).toThrow();
  });
});
