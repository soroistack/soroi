import { describe, expect, it } from "vitest";
import { createPorkbunClient } from "~/providers/porkbun/client";
import { createPorkbunRegistrar } from "~/providers/porkbun/registrar";
import { parsePorkbunEvent } from "~/providers/porkbun/webhook-event";
import {
  signPorkbunPayload,
  verifyPorkbunSignature,
} from "~/providers/porkbun/webhook-signature";

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

function urlOf(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

// A scripted Porkbun: answers by path, records every request.
function fakeFetch(answers: Record<string, (body: unknown) => unknown>) {
  const calls: Call[] = [];
  const fetchFn = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = urlOf(input);
    const path = url.replace("https://api.porkbun.com/api/json/v3", "");
    const body: unknown =
      typeof init?.body === "string" ? JSON.parse(init.body) : null;
    calls.push({
      url,
      method: init?.method ?? "GET",
      headers: (init?.headers ?? {}) as Record<string, string>,
      body,
    });
    const key = Object.keys(answers).find((prefix) => path.startsWith(prefix));
    const json = key ? answers[key]?.(body) : undefined;
    const status =
      json &&
      typeof json === "object" &&
      "status" in json &&
      json.status === "ERROR"
        ? 400
        : 200;
    return Promise.resolve(
      Response.json(json ?? { status: "ERROR", code: "NOT_FOUND" }, { status }),
    );
  };
  return { calls, fetch: fetchFn };
}

const keys = { apiKey: "pk1_sb_test", secretKey: "sk1_sb_test" };

describe("Porkbun client", () => {
  it("sends keys in headers, the idempotency key and the exact cost", async () => {
    const api = fakeFetch({
      "/domain/create/": () => ({
        status: "SUCCESS",
        domain: "a.com",
        cost: 1108,
        orderId: 7,
      }),
    });
    const client = createPorkbunClient({ ...keys, fetch: api.fetch });
    await client.createDomain({
      domain: "a.com",
      costCents: 1108,
      idempotencyKey: "k1",
    });
    const [call] = api.calls;
    expect(call?.url).toBe(
      "https://api.porkbun.com/api/json/v3/domain/create/a.com",
    );
    expect(call?.headers["X-API-Key"]).toBe("pk1_sb_test");
    expect(call?.headers["Idempotency-Key"]).toBe("k1");
    expect(call?.body).toEqual({
      cost: 1108,
      agreeToTerms: "yes",
      whoisPrivacy: true,
    });
    await client.createDomain({ domain: "a.com", costCents: 0, dryRun: true });
    expect(api.calls[1]?.body).toMatchObject({ dryRun: true });
    expect(JSON.stringify(api.calls.map((entry) => entry.url))).not.toContain(
      "sk1_",
    );
  });

  it("throws errors with Porkbun's code and without the keys", async () => {
    const api = fakeFetch({
      "/domain/create/": () => ({
        status: "ERROR",
        code: "INSUFFICIENT_FUNDS",
        message: "Low.",
      }),
    });
    const client = createPorkbunClient({ ...keys, fetch: api.fetch });
    const error = await client
      .createDomain({ domain: "a.com", costCents: 1 })
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({ porkbunCode: "INSUFFICIENT_FUNDS" });
    expect(String(error)).not.toContain("sk1_sb_test");
  });
});

describe("Porkbun registrar", () => {
  it("maps availability, premium names and prices", async () => {
    const api = fakeFetch({
      "/domain/checkDomain": () => ({
        status: "SUCCESS",
        domains: {
          "free.com": {
            avail: "yes",
            price: "11.08",
            regularPrice: "11.08",
            premium: "no",
            additional: { renewal: { price: "12.08" } },
          },
          "rich.com": { avail: "yes", price: "2500.00", premium: "yes" },
          "taken.com": { avail: "no" },
        },
        unresolved: ["slow.com"],
      }),
    });
    const registrar = createPorkbunRegistrar(
      createPorkbunClient({ ...keys, fetch: api.fetch }),
    );
    const checks = await registrar.checkDomains([
      "free.com",
      "rich.com",
      "taken.com",
      "slow.com",
    ]);
    expect(checks).toEqual([
      {
        domain: "free.com",
        status: "available",
        registration: { cents: 1108, currency: "USD" },
        renewal: { cents: 1208, currency: "USD" },
      },
      {
        domain: "rich.com",
        status: "premium",
        registration: null,
        renewal: null,
      },
      {
        domain: "taken.com",
        status: "taken",
        registration: null,
        renewal: null,
      },
      {
        domain: "slow.com",
        status: "unknown",
        registration: null,
        renewal: null,
      },
    ]);
  });

  it("registers, puts the buyer in as the contact, and turns expected refusals into results", async () => {
    let refuse = false;
    const api = fakeFetch({
      "/domain/create/": () =>
        refuse
          ? { status: "ERROR", code: "INVALID_COST", message: "Price changed." }
          : { status: "SUCCESS", orderId: 9 },
      "/domain/updateContacts/": () => ({ status: "SUCCESS" }),
      "/domain/get/": () => ({
        status: "SUCCESS",
        domain: { domain: "a.com", expireDate: "2027-10-30 12:00:00" },
      }),
    });
    const registrar = createPorkbunRegistrar(
      createPorkbunClient({ ...keys, fetch: api.fetch }),
    );
    const request = {
      domain: "a.com",
      cost: { cents: 1108, currency: "USD" as const },
      contact: {
        kind: "person" as const,
        name: "Mari Maasikas",
        organisation: null,
        email: "mari@example.ee",
        phone: "+372.5551234",
        street: "Pikk 1",
        city: "Tallinn",
        postalCode: "10123",
        state: null,
        country: "EE",
        registryCode: null,
        vatNumber: null,
      },
      nameservers: ["hydrogen.ns.hetzner.com"],
      idempotencyKey: "order-1",
    };
    const done = await registrar.register(request);
    expect(done).toMatchObject({
      ok: true,
      registrarOrderId: "9",
      warnings: [],
    });
    expect(done.ok && done.expiresAt?.toISOString()).toBe(
      "2027-10-30T12:00:00.000Z",
    );
    const contactCall = api.calls.find((call) =>
      call.url.includes("updateContacts"),
    );
    expect(contactCall?.body).toMatchObject({
      contact: {
        firstName: "Mari",
        lastName: "Maasikas",
        phone: "5551234",
        phoneCountryCode: "372",
        country: "EE",
      },
    });
    refuse = true;
    expect(await registrar.register(request)).toMatchObject({
      ok: false,
      reason: "price_changed",
    });
  });
});

describe("Porkbun transfers", () => {
  it("starts a transfer with the auth code and the exact cost, then reads its status", async () => {
    let status = "PENDINGTRANSFER";
    const api = fakeFetch({
      "/domain/transfer/": () => ({
        status: "SUCCESS",
        orderId: 12,
        transferId: 98765,
      }),
      "/domain/getTransfer/": () => ({
        status: "SUCCESS",
        transfer: {
          domain: "a.com",
          status,
          statusDescription:
            status === "CANCELED" ? "The losing registrar refused." : undefined,
        },
      }),
      "/domain/get/": () => ({
        status: "SUCCESS",
        domain: { domain: "a.com", expireDate: "2028-01-05 00:00:00" },
      }),
    });
    const registrar = createPorkbunRegistrar(
      createPorkbunClient({ ...keys, fetch: api.fetch }),
    );
    const started = await registrar.transferIn({
      domain: "a.com",
      authCode: "Xy7#kP2q",
      cost: { cents: 1108, currency: "USD" },
      contact: {
        kind: "person",
        name: "Mari Maasikas",
        organisation: null,
        email: "mari@example.ee",
        phone: "+372.5551234",
        street: "Pikk 1",
        city: "Tallinn",
        postalCode: "10123",
        state: null,
        country: "EE",
        registryCode: null,
        vatNumber: null,
      },
      idempotencyKey: "order-7",
    });
    expect(started).toEqual({ ok: true, transferId: "98765" });
    const call = api.calls.find((entry) => entry.url.includes("/transfer/"));
    expect(call?.body).toMatchObject({ authCode: "Xy7#kP2q", cost: 1108 });
    expect(call?.headers["Idempotency-Key"]).toBe("order-7");

    expect(await registrar.getTransferStatus("a.com", "98765")).toEqual({
      state: "pending",
      detail: "PENDINGTRANSFER",
    });
    status = "DONE";
    const done = await registrar.getTransferStatus("a.com", "98765");
    expect(done.state === "completed" && done.expiresAt?.toISOString()).toBe(
      "2028-01-05T00:00:00.000Z",
    );
    status = "CANCELED";
    expect(await registrar.getTransferStatus("a.com", "98765")).toEqual({
      state: "failed",
      message: "The losing registrar refused.",
    });
  });
});

describe("Porkbun webhooks", () => {
  const secret = "whsec_test";
  const rawBody = JSON.stringify({
    event: "domain.renewed",
    id: "018f9c2a-7b3e-7c41-9b8a-2f1e6d4c5a90",
    createdAt: "2026-10-30T12:00:00Z",
    data: {
      domain: "Example.com",
      tld: "com",
      expireDate: "2027-11-01 18:30:00",
    },
  });
  const nowMs = Date.UTC(2026, 9, 30, 12, 0, 0);
  const timestamp = String(nowMs / 1000);

  it("accepts Porkbun's HMAC of timestamp and raw body", () => {
    const signature = signPorkbunPayload({ rawBody, timestamp, secret });
    expect(
      verifyPorkbunSignature({ rawBody, signature, timestamp, secret, nowMs }),
    ).toBe(true);
  });

  it("refuses a wrong secret, a changed body, a stale timestamp or a missing header", () => {
    const signature = signPorkbunPayload({ rawBody, timestamp, secret });
    expect(
      verifyPorkbunSignature({
        rawBody,
        signature,
        timestamp,
        secret: "other",
        nowMs,
      }),
    ).toBe(false);
    expect(
      verifyPorkbunSignature({
        rawBody: `${rawBody} `,
        signature,
        timestamp,
        secret,
        nowMs,
      }),
    ).toBe(false);
    expect(
      verifyPorkbunSignature({
        rawBody,
        signature,
        timestamp,
        secret,
        nowMs: nowMs + 301_000,
      }),
    ).toBe(false);
    expect(
      verifyPorkbunSignature({
        rawBody,
        signature: null,
        timestamp,
        secret,
        nowMs,
      }),
    ).toBe(false);
    expect(
      verifyPorkbunSignature({
        rawBody,
        signature,
        timestamp,
        secret: "",
        nowMs,
      }),
    ).toBe(false);
  });

  it("reads renewals and ignores DNS events", () => {
    expect(parsePorkbunEvent(rawBody)).toEqual({
      id: "018f9c2a-7b3e-7c41-9b8a-2f1e6d4c5a90",
      type: "domain.renewed",
      kind: "renewed",
      domain: "example.com",
      expiresAt: new Date("2027-11-01T18:30:00Z"),
    });
    expect(
      parsePorkbunEvent(
        JSON.stringify({
          event: "dns.record.created",
          id: "x",
          data: { domain: "a.com" },
        }),
      ),
    ).toMatchObject({ kind: "other" });
    expect(parsePorkbunEvent("not json")).toBeNull();
  });
});
