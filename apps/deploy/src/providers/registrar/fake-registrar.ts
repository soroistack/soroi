import type {
  Currency,
  DomainCheck,
  Money,
  RegistrantContact,
  Registrar,
  RegistrarFailureReason,
  RegistrarId,
} from "~/providers/registrar/capabilities";
import { tldOf } from "~/providers/registrar/capabilities";

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export interface FakeRegistration {
  domain: string;
  expiresAt: Date;
  registrarAutoRenew: boolean;
  nameservers: string[];
  contact: RegistrantContact;
}

export interface FakeRegistrarOptions {
  id: RegistrarId;
  currency: Currency;
  // Registration and renewal prices in minor units per TLD.
  prices: Record<string, { registration: number; renewal: number }>;
  balanceCents?: number;
  now?: () => Date;
}

// An in-memory registrar for tests and development. Names that start with "taken" are taken,
// names that contain "premium" are premium. Tests queue failures with failNext().
export function createFakeRegistrar(options: FakeRegistrarOptions) {
  const now = options.now ?? (() => new Date());
  const registrations = new Map<string, FakeRegistration>();
  const replies = new Map<string, unknown>();
  const failures: {
    method: "register" | "renew" | "setNameservers" | "transferIn";
    reason: RegistrarFailureReason | "throw";
  }[] = [];
  const calls: { method: string; domain: string }[] = [];
  // Transfers in, by domain. Tests settle them with completeTransfer or failTransfer.
  const transfers = new Map<
    string,
    {
      state: "pending" | "completed" | "failed";
      authCode: string;
      contact: RegistrantContact;
    }
  >();
  const taken = new Set<string>();
  const state = { balanceCents: options.balanceCents ?? 100_000 };

  const money = (cents: number): Money => ({
    cents,
    currency: options.currency,
  });

  function priceOf(domain: string) {
    return options.prices[tldOf(domain)] ?? null;
  }

  function statusOf(domain: string): DomainCheck["status"] {
    const label = domain.split(".")[0] ?? "";
    if (!priceOf(domain)) return "invalid";
    if (
      registrations.has(domain) ||
      taken.has(domain) ||
      label.startsWith("taken")
    ) {
      return "taken";
    }
    if (label.includes("premium")) return "premium";
    return "available";
  }

  function takeFailure(method: (typeof failures)[number]["method"]) {
    const index = failures.findIndex((failure) => failure.method === method);
    if (index === -1) return null;
    const [failure] = failures.splice(index, 1);
    if (failure?.reason === "throw") {
      throw new Error(`Fake ${options.id} ${method} failed.`);
    }
    return failure
      ? {
          ok: false as const,
          reason: failure.reason,
          message: `Fake ${options.id} refused: ${failure.reason}.`,
        }
      : null;
  }

  function sameCost(cost: Money, cents: number | undefined) {
    return cost.currency === options.currency && cost.cents === cents;
  }

  const registrar: Registrar = {
    id: options.id,

    checkDomains: (domains) =>
      Promise.resolve(
        domains.map((domain) => {
          calls.push({ method: "checkDomains", domain });
          const status = statusOf(domain);
          const price = priceOf(domain);
          return status === "available" && price
            ? {
                domain,
                status,
                registration: money(price.registration),
                renewal: money(price.renewal),
              }
            : { domain, status, registration: null, renewal: null };
        }),
      ),

    getPrices: (tlds) =>
      Promise.resolve(
        Object.entries(options.prices)
          .filter(([tld]) => tlds.length === 0 || tlds.includes(tld))
          .map(([tld, price]) => ({
            tld,
            registration: money(price.registration),
            renewal: money(price.renewal),
            transfer: money(price.renewal),
          })),
      ),

    register: (request) => {
      calls.push({ method: "register", domain: request.domain });
      const replay = replies.get(request.idempotencyKey);
      if (replay) return Promise.resolve(replay as never);
      const failure = takeFailure("register");
      if (failure) return Promise.resolve(failure);
      const status = statusOf(request.domain);
      if (status !== "available") {
        return Promise.resolve({
          ok: false as const,
          reason: status === "premium" ? "premium" : "unavailable",
          message: `${request.domain} is not available.`,
        } satisfies {
          ok: false;
          reason: RegistrarFailureReason;
          message: string;
        });
      }
      if (!sameCost(request.cost, priceOf(request.domain)?.registration)) {
        return Promise.resolve({
          ok: false as const,
          reason: "price_changed" as const,
          message: "The price changed.",
        });
      }
      if (state.balanceCents < request.cost.cents) {
        return Promise.resolve({
          ok: false as const,
          reason: "insufficient_funds" as const,
          message: "The registrar balance is too low.",
        });
      }
      state.balanceCents -= request.cost.cents;
      const expiresAt = new Date(now().getTime() + YEAR_MS);
      registrations.set(request.domain, {
        domain: request.domain,
        expiresAt,
        registrarAutoRenew: true,
        nameservers: request.nameservers,
        contact: request.contact,
      });
      const result = {
        ok: true as const,
        expiresAt,
        registrarOrderId: `fake-${replies.size + 1}`,
        warnings: [],
      };
      replies.set(request.idempotencyKey, result);
      return Promise.resolve(result);
    },

    renew: (request) => {
      calls.push({ method: "renew", domain: request.domain });
      const replay = replies.get(request.idempotencyKey);
      if (replay) return Promise.resolve(replay as never);
      const failure = takeFailure("renew");
      if (failure) return Promise.resolve(failure);
      const found = registrations.get(request.domain);
      if (!found) {
        return Promise.resolve({
          ok: false as const,
          reason: "rejected" as const,
          message: `${request.domain} is not in the account.`,
        });
      }
      if (!sameCost(request.cost, priceOf(request.domain)?.renewal)) {
        return Promise.resolve({
          ok: false as const,
          reason: "price_changed" as const,
          message: "The renewal price changed.",
        });
      }
      state.balanceCents -= request.cost.cents;
      found.expiresAt = new Date(found.expiresAt.getTime() + YEAR_MS);
      const result = { ok: true as const, expiresAt: found.expiresAt };
      replies.set(request.idempotencyKey, result);
      return Promise.resolve(result);
    },

    setRegistrarAutoRenew: (domain, on) => {
      calls.push({ method: "setRegistrarAutoRenew", domain });
      const found = registrations.get(domain);
      if (found) found.registrarAutoRenew = on;
      return Promise.resolve();
    },

    setNameservers: (domain, nameservers) => {
      calls.push({ method: "setNameservers", domain });
      const failure = takeFailure("setNameservers");
      if (failure) {
        return Promise.reject(new Error(failure.message));
      }
      const found = registrations.get(domain);
      if (!found)
        return Promise.reject(new Error(`${domain} is not in the account.`));
      found.nameservers = [...nameservers];
      return Promise.resolve();
    },

    transferIn: (request) => {
      calls.push({ method: "transferIn", domain: request.domain });
      const replay = replies.get(request.idempotencyKey);
      if (replay) return Promise.resolve(replay as never);
      const failure = takeFailure("transferIn");
      if (failure) return Promise.resolve(failure);
      if (statusOf(request.domain) !== "taken") {
        return Promise.resolve({
          ok: false as const,
          reason: "rejected" as const,
          message: `${request.domain} is not registered anywhere.`,
        });
      }
      if (!sameCost(request.cost, priceOf(request.domain)?.renewal)) {
        return Promise.resolve({
          ok: false as const,
          reason: "price_changed" as const,
          message: "The transfer price changed.",
        });
      }
      state.balanceCents -= request.cost.cents;
      transfers.set(request.domain, {
        state: "pending",
        authCode: request.authCode,
        contact: request.contact,
      });
      const result = {
        ok: true as const,
        transferId: `fake-transfer-${transfers.size}`,
      };
      replies.set(request.idempotencyKey, result);
      return Promise.resolve(result);
    },

    getTransferStatus: (domain) => {
      calls.push({ method: "getTransferStatus", domain });
      const transfer = transfers.get(domain);
      if (!transfer || transfer.state === "pending") {
        return Promise.resolve({
          state: "pending" as const,
          detail: "PENDINGTRANSFER",
        });
      }
      if (transfer.state === "failed") {
        return Promise.resolve({
          state: "failed" as const,
          message: "The current registrar refused the transfer.",
        });
      }
      return Promise.resolve({
        state: "completed" as const,
        expiresAt: registrations.get(domain)?.expiresAt ?? null,
      });
    },

    getAuthCode: (domain) =>
      Promise.resolve(
        registrations.has(domain) ? `fake-auth-${domain.length}` : null,
      ),

    getBalance: () => Promise.resolve(money(state.balanceCents)),
  };

  return {
    registrar,
    registrations,
    calls,
    takeName: (domain: string) => taken.add(domain),
    transfers,
    // The old registrar let it go: the domain is now in the account, a year longer.
    completeTransfer: (domain: string) => {
      const transfer = transfers.get(domain);
      if (!transfer) throw new Error(`No fake transfer of ${domain}.`);
      transfer.state = "completed";
      registrations.set(domain, {
        domain,
        expiresAt: new Date(now().getTime() + 2 * YEAR_MS),
        registrarAutoRenew: true,
        nameservers: ["ns1.old-registrar.test", "ns2.old-registrar.test"],
        contact: transfer.contact,
      });
    },
    failTransfer: (domain: string) => {
      const transfer = transfers.get(domain);
      if (!transfer) throw new Error(`No fake transfer of ${domain}.`);
      transfer.state = "failed";
    },
    failNext: (
      method: (typeof failures)[number]["method"],
      reason: (typeof failures)[number]["reason"],
    ) => failures.push({ method, reason }),
    setBalance: (cents: number) => {
      state.balanceCents = cents;
    },
  };
}

export type FakeRegistrar = ReturnType<typeof createFakeRegistrar>;

// Development and test prices. Porkbun sells in USD, INWX in EUR.
export function createFakePorkbun(now?: () => Date) {
  return createFakeRegistrar({
    id: "porkbun",
    currency: "USD",
    now,
    prices: {
      com: { registration: 1108, renewal: 1108 },
      net: { registration: 1252, renewal: 1252 },
      org: { registration: 1074, renewal: 1074 },
      dev: { registration: 1251, renewal: 1251 },
      app: { registration: 1471, renewal: 1471 },
      io: { registration: 3802, renewal: 3802 },
      ai: { registration: 7500, renewal: 7500 },
      co: { registration: 1021, renewal: 2599 },
      eu: { registration: 509, renewal: 509 },
    },
  });
}

export function createFakeInwx(now?: () => Date) {
  return createFakeRegistrar({
    id: "inwx",
    currency: "EUR",
    now,
    prices: {
      ee: { registration: 1190, renewal: 1190 },
      fi: { registration: 1490, renewal: 1490 },
    },
  });
}
