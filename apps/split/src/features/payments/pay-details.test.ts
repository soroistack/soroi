import { describe, expect, it } from "vitest";
import {
  checkHandle,
  checkIban,
  checkMethod,
  epcPayload,
  formatIban,
  maskIban,
  methodLink,
  methodShort,
  paymentReference,
} from "~/features/payments/pay-details";
import { qrPath } from "~/features/payments/qr";

describe("checkIban", () => {
  it.each([
    ["EE38 2200 2210 2014 5685", "EE382200221020145685"],
    ["de89 3704 0044 0532 0130 00", "DE89370400440532013000"],
    ["GB82-WEST-1234-5698-7654-32", "GB82WEST12345698765432"],
    ["NO9386011117947", "NO9386011117947"],
  ])("takes %s", (text, iban) => {
    expect(checkIban(text)).toEqual({ ok: true, value: iban });
  });

  it.each([
    ["", "Enter the IBAN."],
    ["1234", "An IBAN starts with a country code, like EE or DE."],
    ["ZZ12 3456", "ZZ is not a country with IBANs."],
    [
      "EE38 2200 2210 2014 568",
      "An IBAN from EE has 20 characters. This one has 19.",
    ],
    [
      "EE38 2200 2210 2014 5686",
      "This IBAN has a typo: its check digits do not match.",
    ],
    [
      "EE3A 2200 2210 2014 5685",
      "An IBAN has only letters and digits after the country code.",
    ],
  ])("refuses %j", (text, error) => {
    expect(checkIban(text)).toEqual({ ok: false, error });
  });

  it("formats and masks", () => {
    expect(formatIban("EE382200221020145685")).toBe("EE38 2200 2210 2014 5685");
    expect(maskIban("EE382200221020145685")).toBe("EE38 •••• 5685");
  });
});

describe("checkHandle", () => {
  it.each([
    ["revolut", "https://revolut.me/kaarel", "kaarel"],
    ["revolut", "@kaarel.o", "kaarel.o"],
    ["paypal", "paypal.me/KaarelO/10EUR", "KaarelO"],
    ["paypal", "https://www.paypal.com/paypalme/kaarelo", "kaarelo"],
    ["wise", "https://wise.com/pay/me/kaarelo12", "kaarelo12"],
  ] as const)("%s takes %s", (kind, text, value) => {
    expect(checkHandle(kind, text)).toEqual({ ok: true, value });
  });

  it("refuses a name with spaces", () => {
    expect(checkHandle("paypal", "kaarel o").ok).toBe(false);
    expect(checkHandle("revolut", "").ok).toBe(false);
  });
});

describe("checkMethod", () => {
  it("needs a holder for an IBAN", () => {
    expect(checkMethod("iban", "EE382200221020145685", " ")).toEqual({
      ok: false,
      error: "Enter the account holder's name.",
    });
    expect(
      checkMethod("iban", "EE38 2200 2210 2014 5685", " Mari  Tamm "),
    ).toEqual({ ok: true, value: "EE382200221020145685", holder: "Mari Tamm" });
  });
});

describe("links", () => {
  it("puts the amount in PayPal.me only", () => {
    const amount = { minor: 1250, currency: "EUR" };
    expect(methodLink("paypal", "kaarelo", amount)).toBe(
      "https://paypal.me/kaarelo/12.50EUR",
    );
    expect(methodLink("revolut", "kaarel", amount)).toBe(
      "https://revolut.me/kaarel",
    );
    expect(methodLink("wise", "kaarelo12", amount)).toBe(
      "https://wise.com/pay/me/kaarelo12",
    );
    expect(methodLink("iban", "EE382200221020145685", amount)).toBeNull();
  });

  it("shows a short form", () => {
    expect(methodShort("revolut", "kaarel")).toBe("revolut.me/kaarel");
    expect(methodShort("wise", "k12")).toBe("wise.com/pay/me/k12");
    expect(methodShort("iban", "EE382200221020145685")).toBe("EE38 •••• 5685");
  });
});

describe("epcPayload", () => {
  const base = {
    name: "Mari Tamm",
    iban: "EE382200221020145685",
    reference: paymentReference(" Trip "),
  };

  it("writes the EPC lines", () => {
    expect(epcPayload({ ...base, minor: 1250, currency: "EUR" })).toBe(
      "BCD\n002\n1\nSCT\n\nMari Tamm\nEE382200221020145685\nEUR12.50\n\n\nSoroi Split, Trip",
    );
  });

  it("refuses other currencies and empty amounts", () => {
    expect(epcPayload({ ...base, minor: 1250, currency: "USD" })).toBeNull();
    expect(epcPayload({ ...base, minor: 0, currency: "EUR" })).toBeNull();
  });

  it("encodes as a QR path", () => {
    const qr = qrPath(epcPayload({ ...base, minor: 1250, currency: "EUR" })!);
    expect(qr.size).toBeGreaterThan(20);
    expect(qr.path.startsWith("M0 0h7v1h-7z")).toBe(true);
  });
});
