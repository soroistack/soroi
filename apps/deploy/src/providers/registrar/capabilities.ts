// What Dokkr needs from a domain registrar. Porkbun and INWX implement it, and so do the fakes.
// Registrar response shapes never leave their provider folder.

export const REGISTRAR_IDS = ["porkbun", "inwx"] as const;
export type RegistrarId = (typeof REGISTRAR_IDS)[number];

export type Currency = "USD" | "EUR";

// An amount in minor units (cents) of its currency.
export interface Money {
  cents: number;
  currency: Currency;
}

export interface TldPrice {
  tld: string;
  registration: Money;
  renewal: Money;
  transfer: Money | null;
}

export type AvailabilityStatus =
  | "available"
  | "taken"
  // Priced by the registry above the standard price. Dokkr does not sell these.
  | "premium"
  // The registry did not answer. Neither available nor taken.
  | "unknown"
  | "invalid";

export interface DomainCheck {
  domain: string;
  status: AvailabilityStatus;
  // The registrar's cost for one year. Null when the name is not available.
  registration: Money | null;
  renewal: Money | null;
}

// The person or organisation that owns the domain. Domains are registered in the user's own name.
export interface RegistrantContact {
  kind: "person" | "organisation";
  name: string;
  organisation: string | null;
  email: string;
  // E.164 with a dot after the country code, e.g. "+372.5551234".
  phone: string;
  street: string;
  city: string;
  postalCode: string;
  state: string | null;
  // ISO 3166-1 alpha-2, e.g. "EE".
  country: string;
  // Personal ID code or company registry code, where the registry asks for one (.ee).
  registryCode: string | null;
  vatNumber: string | null;
}

export type RegistrarFailureReason =
  | "unavailable"
  | "premium"
  | "price_changed"
  | "insufficient_funds"
  | "contact_rejected"
  | "too_soon"
  | "rejected";

export type RegistrarResult<T> =
  | ({ ok: true } & T)
  | { ok: false; reason: RegistrarFailureReason; message: string };

export interface RegisterRequest {
  domain: string;
  // The exact registrar cost the caller quoted. A registrar that sees another price refuses.
  cost: Money;
  contact: RegistrantContact;
  nameservers: string[];
  // The same key on a retry returns the first answer. It never registers twice.
  idempotencyKey: string;
}

export interface RenewRequest {
  domain: string;
  cost: Money;
  currentExpiry: Date;
  idempotencyKey: string;
}

export interface TransferRequest {
  domain: string;
  // The EPP code. Pass it straight through. Never store or log it.
  authCode: string;
  cost: Money;
  contact: RegistrantContact;
  idempotencyKey: string;
}

// Where an inbound transfer stands. Transfers take up to 5 days at the registry.
export type TransferStatus =
  | { state: "pending"; detail: string | null }
  | { state: "completed"; expiresAt: Date | null }
  | { state: "failed"; message: string };

export interface Registrar {
  id: RegistrarId;
  checkDomains(domains: string[]): Promise<DomainCheck[]>;
  // Prices of these TLDs, or of every TLD the registrar sells when the list is empty.
  getPrices(tlds: string[]): Promise<TldPrice[]>;
  register(request: RegisterRequest): Promise<
    RegistrarResult<{
      expiresAt: Date | null;
      registrarOrderId: string | null;
      // Steps after the purchase that did not work, e.g. setting the contact. The domain exists.
      warnings: string[];
    }>
  >;
  renew(
    request: RenewRequest,
  ): Promise<RegistrarResult<{ expiresAt: Date | null }>>;
  // Dokkr renews by itself. The registrar's own auto-renew stays off.
  setRegistrarAutoRenew(domain: string, on: boolean): Promise<void>;
  setNameservers(domain: string, nameservers: string[]): Promise<void>;
  transferIn(
    request: TransferRequest,
  ): Promise<RegistrarResult<{ transferId: string | null }>>;
  // Asks the registrar where a transfer started with transferIn stands.
  getTransferStatus(
    domain: string,
    transferId: string | null,
  ): Promise<TransferStatus>;
  // The EPP code to move the domain away. Null when the registrar's API does not give it.
  getAuthCode(domain: string): Promise<string | null>;
  getBalance(): Promise<Money>;
}

// "Example.COM." becomes "com".
export function tldOf(domain: string) {
  return domain.trim().toLowerCase().replace(/\.$/, "").split(".").at(-1) ?? "";
}

// Parses a decimal price string like "9.73" into cents. Throws on anything else.
export function decimalToMinor(value: string | number) {
  const text = typeof value === "number" ? value.toFixed(2) : value.trim();
  const match = /^(\d+)(?:\.(\d{1,2})\d*)?$/.exec(text);
  if (!match?.[1]) throw new Error(`"${text}" is not a price.`);
  return Number(match[1]) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
}
