import type { PorkbunCheck, PorkbunClient } from "~/providers/porkbun/client";
import type {
  DomainCheck,
  Money,
  RegistrantContact,
  Registrar,
  RegistrarFailureReason,
} from "~/providers/registrar/capabilities";
import { porkbunCodeOf } from "~/providers/porkbun/client";
import { decimalToMinor } from "~/providers/registrar/capabilities";

const BULK_CHECK_LIMIT = 25;

const usd = (value: string): Money => ({
  cents: decimalToMinor(value),
  currency: "USD",
});

function toCheck(domain: string, check: PorkbunCheck): DomainCheck {
  const renewal = check.additional?.renewal?.price;
  if (check.avail !== "yes") {
    return { domain, status: "taken", registration: null, renewal: null };
  }
  if (check.premium === "yes") {
    return { domain, status: "premium", registration: null, renewal: null };
  }
  if (!check.price) {
    return { domain, status: "unknown", registration: null, renewal: null };
  }
  return {
    domain,
    status: "available",
    registration: usd(check.price),
    renewal: renewal ? usd(renewal) : usd(check.regularPrice ?? check.price),
  };
}

// Porkbun error codes are stable strings. These groups are the ones a buyer can act on.
export function porkbunFailure(code: string): RegistrarFailureReason | null {
  if (code.includes("FUNDS")) return "insufficient_funds";
  if (code.includes("PREMIUM")) return "premium";
  if (code.includes("COST") || code.includes("PRICE")) return "price_changed";
  if (code.includes("AVAIL") || code.includes("TAKEN")) return "unavailable";
  if (code.includes("TOO_SOON")) return "too_soon";
  if (code.includes("CONTACT") || code.includes("ADDRESS")) {
    return "contact_rejected";
  }
  return null;
}

function splitName(name: string) {
  const parts = name.trim().split(/\s+/);
  const last = parts.length > 1 ? (parts.pop() ?? "") : "";
  return { firstName: parts.join(" "), lastName: last || parts.join(" ") };
}

export function toPorkbunContact(contact: RegistrantContact) {
  const [countryCode = "", number = ""] = contact.phone
    .replace(/^\+/, "")
    .split(".");
  return {
    ...splitName(contact.name),
    organization: contact.organisation ?? "",
    address1: contact.street,
    city: contact.city,
    state: contact.state ?? "",
    postalCode: contact.postalCode,
    country: contact.country,
    phone: number,
    phoneCountryCode: countryCode,
    email: contact.email,
  };
}

// Expected refusals come back as { ok: false }. Network and server errors throw.
async function guarded<T extends object>(run: () => Promise<T>) {
  try {
    return { ok: true as const, ...(await run()) };
  } catch (error) {
    const code = porkbunCodeOf(error);
    const reason = code ? porkbunFailure(code) : null;
    if (!reason) throw error;
    return {
      ok: false as const,
      reason,
      message: error instanceof Error ? error.message : "Porkbun refused.",
    };
  }
}

function parseDate(value: string | undefined) {
  if (!value) return null;
  const date = new Date(
    `${value.replace(" ", "T")}${value.includes("Z") ? "" : "Z"}`,
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

export function createPorkbunRegistrar(client: PorkbunClient): Registrar {
  return {
    id: "porkbun",

    checkDomains: async (domains) => {
      const results: DomainCheck[] = [];
      for (let start = 0; start < domains.length; start += BULK_CHECK_LIMIT) {
        const batch = domains.slice(start, start + BULK_CHECK_LIMIT);
        const answer = await client.checkDomains(batch);
        const unresolved = new Set(answer.unresolved ?? []);
        for (const domain of batch) {
          const check = answer.domains[domain];
          if (check) results.push(toCheck(domain, check));
          else {
            results.push({
              domain,
              status: unresolved.has(domain) ? "unknown" : "invalid",
              registration: null,
              renewal: null,
            });
          }
        }
      }
      return results;
    },

    getPrices: async (tlds) => {
      const answer = await client.getPricing(tlds);
      return Object.entries(answer.pricing).map(([tld, price]) => ({
        tld,
        registration: usd(price.registration),
        renewal: usd(price.renewal),
        transfer: price.transfer ? usd(price.transfer) : null,
      }));
    },

    register: async (request) => {
      if (request.cost.currency !== "USD") {
        throw new Error("Porkbun prices are in USD.");
      }
      const created = await guarded(() =>
        client.createDomain({
          domain: request.domain,
          costCents: request.cost.cents,
          idempotencyKey: request.idempotencyKey,
        }),
      );
      if (!created.ok) return created;
      const warnings: string[] = [];
      // Porkbun registers under the account's contact. This moves the domain into the buyer's name.
      try {
        await client.updateContacts(
          request.domain,
          toPorkbunContact(request.contact),
          `${request.idempotencyKey}-contact`,
        );
      } catch (error) {
        warnings.push(
          `Setting the registrant contact failed: ${error instanceof Error ? error.message : "unknown error"}`,
        );
      }
      let expiresAt: Date | null = null;
      try {
        expiresAt = parseDate(
          (await client.getDomain(request.domain)).domain.expireDate,
        );
      } catch {
        // The expiry date is read again by the renewal job.
      }
      return {
        ok: true,
        expiresAt,
        registrarOrderId: created.orderId ? String(created.orderId) : null,
        warnings,
      };
    },

    renew: async (request) => {
      const renewed = await guarded(() =>
        client.renewDomain({
          domain: request.domain,
          costCents: request.cost.cents,
          idempotencyKey: request.idempotencyKey,
        }),
      );
      if (!renewed.ok) return renewed;
      return { ok: true, expiresAt: parseDate(renewed.expirationDate) };
    },

    setRegistrarAutoRenew: async (domain, on) => {
      await client.updateAutoRenew(domain, on);
    },

    setNameservers: async (domain, nameservers) => {
      await client.updateNameservers(domain, nameservers);
    },

    transferIn: async (request) => {
      const started = await guarded(() =>
        client.transferDomain({
          domain: request.domain,
          authCode: request.authCode,
          costCents: request.cost.cents,
          idempotencyKey: request.idempotencyKey,
        }),
      );
      if (!started.ok) return started;
      return {
        ok: true,
        transferId: started.transferId ? String(started.transferId) : null,
      };
    },

    getTransferStatus: async (domain) => {
      const { transfer } = await client.getTransfer(domain);
      const status = transfer.status.toUpperCase();
      if (status === "DONE") {
        let expiresAt: Date | null = null;
        try {
          expiresAt = parseDate(
            (await client.getDomain(domain)).domain.expireDate,
          );
        } catch {
          // The renewal job reads the expiry date again.
        }
        return { state: "completed", expiresAt };
      }
      if (status === "CANCELED") {
        return {
          state: "failed",
          message:
            transfer.statusDescription ??
            "The transfer was canceled at the registry.",
        };
      }
      return { state: "pending", detail: transfer.statusDescription ?? status };
    },

    // The v3 API has no call that reads a domain's auth code.
    getAuthCode: () => Promise.resolve(null),

    getBalance: async () => ({
      cents: (await client.getBalance()).balance,
      currency: "USD",
    }),
  };
}
