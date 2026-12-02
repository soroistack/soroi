import { describe, expect, it } from "vitest";
import {
  canMoveOrder,
  contactProblemsFor,
  domainContactInput,
  invoiceLine,
  isGenericTld,
  ORDER_STATUSES,
  planNeedsPayment,
  purchaseDomainInput,
  searchCandidates,
  transferAuthCode,
  transferDomainInput,
  transferSteps,
  validateContactForm,
} from "~/features/domains/domains";

const person = domainContactInput.parse({
  kind: "person",
  name: "Mari Maasikas",
  email: "mari@example.ee",
  phone: "+372 555 1234",
  street: "Pikk 1",
  city: "Tallinn",
  postalCode: "10123",
  country: "ee",
});

describe("domain owner rules per TLD", () => {
  it("normalizes the phone and country", () => {
    expect(person.phone).toBe("+372.5551234");
    expect(person.country).toBe("EE");
    expect(person.organisation).toBeNull();
    expect(
      domainContactInput.safeParse({ ...person, phone: "5551234" }).success,
    ).toBe(false);
  });

  it(".eu needs an EU or EEA country", () => {
    expect(contactProblemsFor("eu", person)).toEqual({});
    expect(contactProblemsFor("eu", { ...person, country: "NO" })).toEqual({});
    expect(
      contactProblemsFor("eu", { ...person, country: "US" }),
    ).toHaveProperty("country");
  });

  it(".ee needs an ID code: 11 digits for Estonians, 8 for Estonian companies", () => {
    expect(contactProblemsFor("ee", person)).toHaveProperty("registryCode");
    expect(
      contactProblemsFor("ee", { ...person, registryCode: "12345" }),
    ).toHaveProperty("registryCode");
    expect(
      contactProblemsFor("ee", { ...person, registryCode: "38001010000" }),
    ).toEqual({});
    const company = {
      ...person,
      kind: "organisation" as const,
      organisation: "Maasikas OÜ",
      registryCode: "12345678",
    };
    expect(contactProblemsFor("ee", company)).toEqual({});
    // A foreign owner gives their own country's ID; Dokkr does not check its format.
    expect(
      contactProblemsFor("ee", {
        ...person,
        country: "DE",
        registryCode: "L01X00T47",
      }),
    ).toEqual({});
  });

  it(".fi needs an ID only from Finnish owners; organisations need a name", () => {
    expect(contactProblemsFor("fi", person)).toEqual({});
    expect(
      contactProblemsFor("fi", { ...person, country: "FI" }),
    ).toHaveProperty("registryCode");
    expect(
      contactProblemsFor("com", { ...person, kind: "organisation" }),
    ).toHaveProperty("organisation");
    expect(contactProblemsFor("com", person)).toEqual({});
  });

  it("validates the buy dialog form against every TLD", () => {
    const form = {
      kind: "person" as const,
      name: "Mari Maasikas",
      organisation: "",
      email: "mari@example.ee",
      phone: "+372 5551234",
      street: "Pikk 1",
      city: "Tallinn",
      postalCode: "10123",
      state: "",
      country: "EE",
      registryCode: "",
      vatNumber: "",
    };
    expect(validateContactForm(form, ["com"]).ok).toBe(true);
    const ee = validateContactForm(form, ["ee"]);
    expect(ee.ok ? null : Object.keys(ee.problems)).toEqual(["registryCode"]);
    const broken = validateContactForm({ ...form, email: "no" }, ["com"]);
    expect(broken.ok ? null : Object.keys(broken.problems)).toEqual(["email"]);
  });
});

describe("domain orders", () => {
  it("moves only forward along the state machine", () => {
    expect(canMoveOrder("quoted", "charged")).toBe(true);
    expect(canMoveOrder("charged", "registering")).toBe(true);
    expect(canMoveOrder("registering", "active")).toBe(true);
    expect(canMoveOrder("registering", "failed_refunded")).toBe(true);
    expect(canMoveOrder("payment_failed", "charged")).toBe(true);
    expect(canMoveOrder("active", "failed_refunded")).toBe(false);
    expect(canMoveOrder("failed_refunded", "charged")).toBe(false);
    expect(canMoveOrder("quoted", "registering")).toBe(false);
    for (const status of ORDER_STATUSES) {
      expect(canMoveOrder("active", status)).toBe(false);
      expect(canMoveOrder("transfer_failed_refunded", status)).toBe(false);
    }
  });

  it("moves a transfer from pending to active or refunded, never back", () => {
    expect(canMoveOrder("registering", "transfer_pending")).toBe(true);
    expect(canMoveOrder("transfer_pending", "active")).toBe(true);
    expect(canMoveOrder("transfer_pending", "transfer_failed_refunded")).toBe(
      true,
    );
    expect(canMoveOrder("transfer_pending", "refund_failed")).toBe(true);
    expect(canMoveOrder("refund_failed", "transfer_failed_refunded")).toBe(
      true,
    );
    expect(canMoveOrder("transfer_pending", "charged")).toBe(false);
    expect(canMoveOrder("charged", "transfer_pending")).toBe(false);
    expect(canMoveOrder("quoted", "transfer_pending")).toBe(false);
  });

  it("names the invoice line after the domain and what was bought", () => {
    expect(invoiceLine({ kind: "register", domain: "launchdokkr.dev" })).toBe(
      "launchdokkr.dev — registration, 1 year",
    );
    expect(invoiceLine({ kind: "renew", domain: "launchdokkr.dev" })).toBe(
      "launchdokkr.dev — renewal, 1 year",
    );
    expect(invoiceLine({ kind: "transfer", domain: "launchdokkr.dev" })).toBe(
      "launchdokkr.dev — transfer to Soroi Deploy, incl. 1 more year",
    );
  });

  it("shows how far a transfer got", () => {
    const states = (status: Parameters<typeof transferSteps>[0]) =>
      transferSteps(status).map((step) => step.status);
    expect(states("charged")).toEqual([
      "done",
      "running",
      "pending",
      "pending",
    ]);
    expect(states("transfer_pending")).toEqual([
      "done",
      "done",
      "running",
      "pending",
    ]);
    expect(states("active")).toEqual(["done", "done", "done", "done"]);
    expect(states("failed_refunded")).toEqual([
      "done",
      "failed",
      "pending",
      "pending",
    ]);
    expect(states("transfer_failed_refunded")).toEqual([
      "done",
      "done",
      "failed",
      "pending",
    ]);
  });

  it("takes a transfer domain and an auth code, never a subdomain", () => {
    expect(
      transferDomainInput.safeParse({ domain: "shop.example.com" }).success,
    ).toBe(false);
    expect(transferDomainInput.parse({ domain: "Example.COM" })).toEqual({
      domain: "example.com",
    });
    expect(transferAuthCode.safeParse("ab").success).toBe(false);
    expect(transferAuthCode.parse("  Xy7#kP2q  ")).toBe("Xy7#kP2q");
  });

  it("knows which plans take a domain payment", () => {
    const cost = { oneOffCents: 1386 };
    expect(
      planNeedsPayment({ operation: "domain.purchase", cost, steps: null }),
    ).toBe(true);
    expect(
      planNeedsPayment({
        operation: "project.setup",
        cost,
        steps: [
          { operation: "server.create" },
          { operation: "domain.purchase" },
        ],
      }),
    ).toBe(true);
    expect(
      planNeedsPayment({ operation: "domain.transfer_in", cost, steps: null }),
    ).toBe(true);
    expect(
      planNeedsPayment({ operation: "server.create", cost: {}, steps: null }),
    ).toBe(false);
    expect(
      planNeedsPayment({
        operation: "domain.set_auto_renew",
        cost: {},
        steps: null,
      }),
    ).toBe(false);
  });
});

describe("domain search", () => {
  it("tries the popular endings for a bare name and keeps a full domain first", () => {
    expect(searchCandidates("combobulator")).toContain("combobulator.app");
    expect(searchCandidates("combobulator")).toHaveLength(11);
    const full = searchCandidates("combobulator.xyz");
    expect(full[0]).toBe("combobulator.xyz");
    expect(full).toContain("combobulator.ee");
  });

  it("buys only registrable domains, not subdomains", () => {
    expect(
      purchaseDomainInput.safeParse({ domain: "shop.example.com" }).success,
    ).toBe(false);
    expect(purchaseDomainInput.parse({ domain: "Example.COM" })).toEqual({
      domain: "example.com",
      autoRenew: true,
    });
    expect(isGenericTld("app")).toBe(true);
    expect(isGenericTld("ee")).toBe(false);
  });
});
