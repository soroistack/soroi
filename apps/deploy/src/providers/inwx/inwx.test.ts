import { describe, expect, it } from "vitest";
import { createInwxClient, INWX_OTE_URL } from "~/providers/inwx/client";
import { createInwxRegistrar, inwxExtData } from "~/providers/inwx/registrar";

function urlOf(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

interface RpcCall {
  url: string;
  method: string;
  params: Record<string, unknown>;
  cookie: string | null;
}

// A scripted domrobot: answers per method, sets a session cookie on login.
function fakeDomrobot(
  answers: Record<string, (params: Record<string, unknown>) => unknown>,
) {
  const calls: RpcCall[] = [];
  const fetchFn = (input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(
      typeof init?.body === "string" ? init.body : "{}",
    ) as { method: string; params: Record<string, unknown> };
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({
      url: urlOf(input),
      method: body.method,
      params: body.params,
      cookie: headers.cookie ?? null,
    });
    if (body.method === "account.login") {
      return Promise.resolve(
        Response.json(
          { code: 1000 },
          { headers: { "set-cookie": "domrobot=s1; path=/" } },
        ),
      );
    }
    const answer = answers[body.method];
    return Promise.resolve(
      Response.json(answer ? answer(body.params) : { code: 2400, msg: "no" }),
    );
  };
  return { calls, fetch: fetchFn };
}

const contact = {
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
  registryCode: "38001010000",
  vatNumber: null,
};

const prices = () => ({
  code: 1000,
  resData: {
    price: [
      { tld: "ee", currency: "EUR", createPrice: 11.9, renewalPrice: 11.9 },
    ],
  },
});

describe("INWX", () => {
  it("logs in once, keeps the session cookie and uses OT&E when asked", async () => {
    const robot = fakeDomrobot({
      "domain.check": () => ({
        code: 1000,
        resData: {
          domain: [
            { domain: "mari.ee", avail: 1 },
            { domain: "taken.ee", avail: 0 },
          ],
        },
      }),
      "domain.getPrices": prices,
    });
    const registrar = createInwxRegistrar(
      createInwxClient({
        username: "orbit",
        password: "pw",
        ote: true,
        fetch: robot.fetch,
      }),
    );
    const checks = await registrar.checkDomains(["mari.ee", "taken.ee"]);
    expect(checks).toEqual([
      {
        domain: "mari.ee",
        status: "available",
        registration: { cents: 1190, currency: "EUR" },
        renewal: { cents: 1190, currency: "EUR" },
      },
      {
        domain: "taken.ee",
        status: "taken",
        registration: null,
        renewal: null,
      },
    ]);
    expect(
      robot.calls.filter((call) => call.method === "account.login"),
    ).toHaveLength(1);
    expect(robot.calls.every((call) => call.url === INWX_OTE_URL)).toBe(true);
    expect(
      robot.calls.find((call) => call.method === "domain.check")?.cookie,
    ).toBe("domrobot=s1");
  });

  it("creates the owner contact, registers with Hetzner nameservers and the .ee ident", async () => {
    let registered = false;
    const robot = fakeDomrobot({
      "domain.getPrices": prices,
      "domain.info": (params) =>
        registered && params.domain === "mari.ee"
          ? { code: 1000, resData: { domain: "mari.ee", exDate: "2027-10-30" } }
          : { code: 2303, msg: "Object does not exist" },
      "contact.create": () => ({ code: 1000, resData: { id: 42 } }),
      "domain.create": () => {
        registered = true;
        return { code: 1000, resData: { roId: 5 } };
      },
    });
    const registrar = createInwxRegistrar(
      createInwxClient({
        username: "orbit",
        password: "pw",
        ote: true,
        fetch: robot.fetch,
      }),
    );
    const request = {
      domain: "mari.ee",
      cost: { cents: 1190, currency: "EUR" as const },
      contact,
      nameservers: [
        "hydrogen.ns.hetzner.com",
        "oxygen.ns.hetzner.com",
        "helium.ns.hetzner.de",
      ],
      idempotencyKey: "order-1",
    };
    expect(await registrar.register(request)).toMatchObject({
      ok: true,
      registrarOrderId: "5",
    });
    const create = robot.calls.find((call) => call.method === "domain.create");
    expect(create?.params).toMatchObject({
      registrant: 42,
      ns: request.nameservers,
      renewalMode: "AUTOEXPIRE",
      extData: inwxExtData("ee", contact),
    });
    // A retry finds the domain in the account and does not register again.
    expect(await registrar.register(request)).toMatchObject({ ok: true });
    expect(
      robot.calls.filter((call) => call.method === "domain.create"),
    ).toHaveLength(1);
    // A changed price is refused before anything is bought.
    expect(
      await registrar.register({
        ...request,
        domain: "other.ee",
        cost: { cents: 990, currency: "EUR" },
      }),
    ).toMatchObject({ ok: false, reason: "price_changed" });
  });

  it("maps INWX result codes to refusals and logs in again after a lost session", async () => {
    let first = true;
    const robot = fakeDomrobot({
      "domain.getPrices": prices,
      "domain.renew": () => {
        if (first) {
          first = false;
          return { code: 2200, msg: "Authentication error" };
        }
        return { code: 2104, msg: "Billing failure" };
      },
    });
    const registrar = createInwxRegistrar(
      createInwxClient({
        username: "orbit",
        password: "pw",
        ote: false,
        fetch: robot.fetch,
      }),
    );
    const renewed = await registrar.renew({
      domain: "mari.ee",
      cost: { cents: 1190, currency: "EUR" },
      currentExpiry: new Date("2026-11-15T00:00:00Z"),
      idempotencyKey: "r1",
    });
    expect(renewed).toMatchObject({ ok: false, reason: "insufficient_funds" });
    expect(
      robot.calls.filter((call) => call.method === "account.login"),
    ).toHaveLength(2);
    expect(
      robot.calls.find((call) => call.method === "domain.renew")?.params,
    ).toMatchObject({
      expiration: "2026-11-15",
    });
  });

  it("checks the transfer price, starts a transfer once and reads its status from domain.info", async () => {
    let status: string | null = null;
    const robot = fakeDomrobot({
      "domain.getPrices": () => ({
        code: 1000,
        resData: {
          price: [
            {
              tld: "ee",
              currency: "EUR",
              createPrice: 11.9,
              renewalPrice: 11.9,
              transferPrice: 9.9,
            },
          ],
        },
      }),
      "domain.info": () =>
        status
          ? {
              code: 1000,
              resData: { domain: "mari.ee", status, exDate: "2028-03-01" },
            }
          : { code: 2303, msg: "Object does not exist" },
      "contact.create": () => ({ code: 1000, resData: { id: 42 } }),
      "domain.transfer": () => {
        status = "TRANSFER REQUESTED";
        return { code: 1001, resData: { roId: 77 } };
      },
    });
    const registrar = createInwxRegistrar(
      createInwxClient({
        username: "orbit",
        password: "pw",
        ote: true,
        fetch: robot.fetch,
      }),
    );
    const request = {
      domain: "mari.ee",
      authCode: "ee-auth-1",
      cost: { cents: 990, currency: "EUR" as const },
      contact,
      idempotencyKey: "t1",
    };
    expect(
      await registrar.transferIn({
        ...request,
        cost: { cents: 1190, currency: "EUR" },
      }),
    ).toMatchObject({ ok: false, reason: "price_changed" });
    expect(await registrar.getTransferStatus("mari.ee", null)).toEqual({
      state: "pending",
      detail: null,
    });
    expect(await registrar.transferIn(request)).toEqual({
      ok: true,
      transferId: "77",
    });
    expect(
      robot.calls.find((call) => call.method === "domain.transfer")?.params,
    ).toMatchObject({ authCode: "ee-auth-1", registrant: 42 });
    // A retry finds the domain in the account and does not start a second transfer.
    expect(await registrar.transferIn(request)).toMatchObject({ ok: true });
    expect(
      robot.calls.filter((call) => call.method === "domain.transfer"),
    ).toHaveLength(1);
    expect(await registrar.getTransferStatus("mari.ee", "77")).toEqual({
      state: "pending",
      detail: "TRANSFER REQUESTED",
    });
    status = "OK";
    const done = await registrar.getTransferStatus("mari.ee", "77");
    expect(done.state === "completed" && done.expiresAt?.toISOString()).toBe(
      "2028-03-01T00:00:00.000Z",
    );
    status = "TRANSFER FAILED";
    expect((await registrar.getTransferStatus("mari.ee", "77")).state).toBe(
      "failed",
    );
  });
});
