import type { InwxClient, InwxContactInput } from "~/providers/inwx/client";
import type {
  DomainCheck,
  Money,
  RegistrantContact,
  Registrar,
  RegistrarFailureReason,
  TldPrice,
} from "~/providers/registrar/capabilities";
import { inwxCodeOf } from "~/providers/inwx/client";
import { decimalToMinor, tldOf } from "~/providers/registrar/capabilities";

function money(value: number, currency: string): Money {
  const code = currency.toUpperCase();
  if (code !== "EUR" && code !== "USD") {
    throw new Error(`INWX returned prices in ${currency}.`);
  }
  return { cents: decimalToMinor(value), currency: code };
}

// INWX result codes a buyer can act on. Other codes throw: the outcome is unknown.
export function inwxFailure(code: number): RegistrarFailureReason | null {
  switch (code) {
    case 2302:
      return "unavailable";
    case 2104:
      return "insufficient_funds";
    case 2105:
      return "too_soon";
    case 2004:
    case 2005:
    case 2306:
    case 2308:
      return "rejected";
    default:
      return null;
  }
}

// Assumption, to verify in OT&E: INWX takes the .ee ident (personal ID code or company
// registry code) as extData. The registry wants the contact's country to match the ident.
export function inwxExtData(tld: string, contact: RegistrantContact) {
  if (tld !== "ee" || !contact.registryCode) return undefined;
  return {
    "EE-IDENT-TYPE": contact.kind === "organisation" ? "org" : "priv",
    "EE-IDENT": contact.registryCode,
    "EE-IDENT-CC": contact.country,
  };
}

export function toInwxContact(contact: RegistrantContact): InwxContactInput {
  return {
    type: contact.kind === "organisation" ? "ORG" : "PERSON",
    name: contact.name,
    ...(contact.organisation ? { org: contact.organisation } : {}),
    street: contact.street,
    city: contact.city,
    pc: contact.postalCode,
    ...(contact.state ? { sp: contact.state } : {}),
    cc: contact.country,
    voice: contact.phone,
    email: contact.email,
  };
}

async function guarded<T extends object>(run: () => Promise<T>) {
  try {
    return { ok: true as const, ...(await run()) };
  } catch (error) {
    const code = inwxCodeOf(error);
    const reason = code === null ? null : inwxFailure(code);
    if (!reason) throw error;
    return {
      ok: false as const,
      reason,
      message: error instanceof Error ? error.message : "INWX refused.",
    };
  }
}

function sameMoney(a: Money, b: Money) {
  return a.cents === b.cents && a.currency === b.currency;
}

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function parseDate(value: string | undefined) {
  if (!value) return null;
  const date = new Date(value.includes("T") ? value : `${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function createInwxRegistrar(client: InwxClient): Registrar {
  async function prices(tlds: string[]): Promise<TldPrice[]> {
    const answer = await client.getPrices(tlds);
    return answer.price.map((price) => ({
      tld: price.tld.replace(/^\./, "").toLowerCase(),
      registration: money(price.createPrice, price.currency),
      renewal: money(price.renewalPrice, price.currency),
      transfer:
        price.transferPrice === undefined
          ? null
          : money(price.transferPrice, price.currency),
    }));
  }

  async function priceOf(domain: string) {
    const tld = tldOf(domain);
    return (await prices([tld])).find((price) => price.tld === tld) ?? null;
  }

  // INWX has no idempotency keys. A domain already in Orbit's account means an earlier try worked.
  async function inAccount(domain: string) {
    try {
      return await client.domainInfo(domain);
    } catch (error) {
      if (inwxCodeOf(error) !== null) return null;
      throw error;
    }
  }

  return {
    id: "inwx",

    checkDomains: async (domains) => {
      if (domains.length === 0) return [];
      const [answer, tldPrices] = await Promise.all([
        client.checkDomains(domains),
        prices([...new Set(domains.map(tldOf))]),
      ]);
      return domains.map((domain): DomainCheck => {
        const found = answer.domain.find((entry) => entry.domain === domain);
        const price = tldPrices.find((entry) => entry.tld === tldOf(domain));
        if (!found) {
          return {
            domain,
            status: "unknown",
            registration: null,
            renewal: null,
          };
        }
        const premium =
          found.premium === true ||
          found.premium === 1 ||
          found.status === "premium";
        if (found.avail !== 1) {
          return { domain, status: "taken", registration: null, renewal: null };
        }
        if (premium) {
          return {
            domain,
            status: "premium",
            registration: null,
            renewal: null,
          };
        }
        if (!price) {
          return {
            domain,
            status: "invalid",
            registration: null,
            renewal: null,
          };
        }
        return {
          domain,
          status: "available",
          registration: price.registration,
          renewal: price.renewal,
        };
      });
    },

    getPrices: prices,

    register: async (request) => {
      const existing = await inAccount(request.domain);
      if (existing) {
        return {
          ok: true,
          expiresAt: parseDate(existing.exDate),
          registrarOrderId: null,
          warnings: [],
        };
      }
      const price = await priceOf(request.domain);
      if (!price || !sameMoney(price.registration, request.cost)) {
        return {
          ok: false,
          reason: "price_changed",
          message: "The registrar's price changed.",
        };
      }
      const contact = await guarded(() =>
        client.createContact(toInwxContact(request.contact)),
      );
      if (!contact.ok) {
        return {
          ok: false,
          reason: "contact_rejected",
          message: contact.message,
        };
      }
      const created = await guarded(() =>
        client.createDomain({
          domain: request.domain,
          contactId: contact.id,
          nameservers: request.nameservers,
          extData: inwxExtData(tldOf(request.domain), request.contact),
        }),
      );
      if (!created.ok) return created;
      const info = await inAccount(request.domain);
      return {
        ok: true,
        expiresAt: parseDate(info?.exDate),
        registrarOrderId: created.roId ? String(created.roId) : null,
        warnings: [],
      };
    },

    renew: async (request) => {
      const price = await priceOf(request.domain);
      if (!price || !sameMoney(price.renewal, request.cost)) {
        return {
          ok: false,
          reason: "price_changed",
          message: "The registrar's renewal price changed.",
        };
      }
      const renewed = await guarded(() =>
        client.renewDomain({
          domain: request.domain,
          expiration: isoDay(request.currentExpiry),
        }),
      );
      if (!renewed.ok) return renewed;
      return { ok: true, expiresAt: parseDate(renewed.expirationDate) };
    },

    setRegistrarAutoRenew: async (domain, on) => {
      await client.updateDomain(domain, {
        renewalMode: on ? "AUTORENEW" : "AUTOEXPIRE",
      });
    },

    setNameservers: async (domain, nameservers) => {
      await client.updateDomain(domain, { ns: nameservers });
    },

    transferIn: async (request) => {
      const price = await priceOf(request.domain);
      if (!price?.transfer || !sameMoney(price.transfer, request.cost)) {
        return {
          ok: false,
          reason: "price_changed",
          message: "The registrar's transfer price changed.",
        };
      }
      // No idempotency keys: a domain already in the account means an earlier try started it.
      const existing = await inAccount(request.domain);
      if (existing) return { ok: true, transferId: null };
      const contact = await guarded(() =>
        client.createContact(toInwxContact(request.contact)),
      );
      if (!contact.ok) {
        return {
          ok: false,
          reason: "contact_rejected",
          message: contact.message,
        };
      }
      const started = await guarded(() =>
        client.transferDomain({
          domain: request.domain,
          authCode: request.authCode,
          contactId: contact.id,
        }),
      );
      if (!started.ok) return started;
      return {
        ok: true,
        transferId: started.roId ? String(started.roId) : null,
      };
    },

    getTransferStatus: async (domain) => {
      const info = await inAccount(domain);
      // The domain shows up in the account once INWX has the transfer order.
      if (!info?.status) return { state: "pending", detail: null };
      const status = info.status.toUpperCase();
      if (status === "OK") {
        return { state: "completed", expiresAt: parseDate(info.exDate) };
      }
      if (/FAIL|CANCEL|DENIED|REJECT|EXPIRED/.test(status)) {
        return {
          state: "failed",
          message: `The transfer ended at the registry: ${info.status}.`,
        };
      }
      return { state: "pending", detail: info.status };
    },

    getAuthCode: async (domain) =>
      (await client.domainInfo(domain)).authCode ?? null,

    getBalance: async () => {
      const balance = await client.accountBalance();
      return money(balance.available, balance.currency);
    },
  };
}
