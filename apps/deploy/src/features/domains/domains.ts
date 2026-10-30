import { z } from "zod/v4";
import { zoneNameSchema } from "~/features/dns/dns";

// The TLDs the "Find a domain" search tries for a bare name, in this order.
export const POPULAR_TLDS = [
  "com",
  "dev",
  "app",
  "io",
  "ai",
  "co",
  "net",
  "org",
  "eu",
  "ee",
  "fi",
] as const;

// gTLDs need the registrant to confirm their email within 15 days (ICANN). ccTLDs do not.
const COUNTRY_CODE_TLD = /^[a-z]{2}$/;
export function isGenericTld(tld: string) {
  return !COUNTRY_CODE_TLD.test(tld);
}

export const ICANN_EMAIL_NOTICE =
  "The registry emails the owner address to confirm it. Click the link within 15 days, or the domain stops working until you do.";

export const NON_REFUNDABLE_NOTICE =
  "Domain purchases are non-refundable. Orbit refunds you only when the registration itself fails.";

export const GDPR_NOTICE =
  "The domain is registered in your name. Orbit is the controller of these details and shares them only with the registrar and the registry, as registration requires.";

export const ORDER_STATUSES = [
  "quoted",
  // The card is authorized in the browser (3-D Secure passed). No money moved yet.
  "authorized",
  "charged",
  "registering",
  "active",
  "failed_refunded",
  // The registration failed and the refund failed too. Operators fix it by hand.
  "refund_failed",
  "payment_failed",
  "canceled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_KINDS = ["register", "renew"] as const;
export type OrderKind = (typeof ORDER_KINDS)[number];

const MOVES: Record<OrderStatus, readonly OrderStatus[]> = {
  quoted: ["authorized", "charged", "payment_failed", "canceled"],
  authorized: ["charged", "payment_failed", "canceled"],
  charged: ["registering", "failed_refunded", "refund_failed"],
  registering: ["active", "failed_refunded", "refund_failed"],
  active: [],
  failed_refunded: [],
  refund_failed: ["failed_refunded"],
  // A renewal whose card was declined is tried again on a later day.
  payment_failed: ["charged", "canceled"],
  canceled: [],
};

// The order state machine. Status only moves along these edges.
export function canMoveOrder(from: OrderStatus, to: OrderStatus) {
  return MOVES[from].includes(to);
}

export const REGISTRATION_STATUSES = [
  "active",
  "expired",
  // An operator suspended it for abuse: Orbit removed its DNS records but keeps the registration.
  "suspended",
] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

// Days before expiry when Orbit emails a reminder, and when it renews.
export const REMINDER_DAYS = [30, 7, 1] as const;
export const RENEW_DAYS_BEFORE_EXPIRY = 30;

// EU and EEA countries. .eu requires the registrant to live or be established in one of them.
export const EU_EEA_COUNTRIES = new Set([
  "AT",
  "BE",
  "BG",
  "HR",
  "CY",
  "CZ",
  "DK",
  "EE",
  "FI",
  "FR",
  "DE",
  "GR",
  "HU",
  "IE",
  "IT",
  "LV",
  "LT",
  "LU",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SK",
  "SI",
  "ES",
  "SE",
  "IS",
  "LI",
  "NO",
]);

const PHONE = /^\+\d{1,3}\.\d{4,14}$/;

export const domainContactInput = z.object({
  kind: z.enum(["person", "organisation"]).default("person"),
  name: z.string().trim().min(2, "Enter the owner's full name.").max(120),
  organisation: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((value) => (value?.length ? value : null)),
  email: z.email("Enter an email address.").max(200),
  phone: z
    .string()
    .trim()
    // "+372 555 1234" and "+372.5551234" both become "+372.5551234".
    .transform((value) => {
      const match = /^\+(\d{1,3})[.\s]+(.+)$/.exec(value);
      return match
        ? `+${match[1]}.${(match[2] ?? "").replace(/\D/g, "")}`
        : value;
    })
    .refine(
      (value) => PHONE.test(value),
      "Start with + and the country code, then a space and the number, e.g. +372 5551234.",
    ),
  street: z.string().trim().min(3, "Enter the street address.").max(200),
  city: z.string().trim().min(1, "Enter the city.").max(100),
  postalCode: z.string().trim().min(2, "Enter the postal code.").max(20),
  state: z
    .string()
    .trim()
    .max(100)
    .nullish()
    .transform((value) => (value?.length ? value : null)),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Pick a country."),
  registryCode: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((value) => (value?.length ? value : null)),
  vatNumber: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((value) => (value?.length ? value : null)),
});

export type DomainContactInput = z.input<typeof domainContactInput>;
export type DomainContact = z.output<typeof domainContactInput>;

export type ContactField = keyof DomainContact;
export type ContactProblems = Partial<Record<ContactField, string>>;

// Rules the registries add for a TLD. Assumptions (see AGENTS.md "Domain buying"):
// .eu: EU/EEA country. .ee: personal ID code (11 digits for Estonians) or company registry code
// (8 digits for Estonian companies). .fi: a Finnish owner gives their ID or business ID.
// Organisations give their organisation name everywhere.
export function contactProblemsFor(
  tld: string,
  contact: DomainContact,
): ContactProblems {
  const problems: ContactProblems = {};
  if (contact.kind === "organisation" && !contact.organisation) {
    problems.organisation = "Enter the organisation's legal name.";
  }
  if (tld === "eu" && !EU_EEA_COUNTRIES.has(contact.country)) {
    problems.country =
      ".eu domains need an owner who lives or is established in the EU or EEA.";
  }
  if (tld === "ee") {
    const code = contact.registryCode ?? "";
    if (!code) {
      problems.registryCode =
        contact.kind === "organisation"
          ? ".ee needs the company's registry code."
          : ".ee needs the owner's personal ID code.";
    } else if (contact.country === "EE") {
      const pattern = contact.kind === "organisation" ? /^\d{8}$/ : /^\d{11}$/;
      if (!pattern.test(code)) {
        problems.registryCode =
          contact.kind === "organisation"
            ? "An Estonian registry code has 8 digits."
            : "An Estonian personal ID code has 11 digits.";
      }
    }
  }
  if (tld === "fi" && contact.country === "FI" && !contact.registryCode) {
    problems.registryCode =
      contact.kind === "organisation"
        ? ".fi needs a Finnish company's business ID (Y-tunnus)."
        : ".fi needs a Finnish owner's personal identity code.";
  }
  return problems;
}

// Which optional fields the buy dialog should show for these TLDs.
export function contactFieldsNeeded(tlds: readonly string[]) {
  return {
    registryCode: tlds.some((tld) => tld === "ee" || tld === "fi"),
    euCountry: tlds.includes("eu"),
  };
}

// A bare name ("combobulator") or a full domain ("combobulator.app").
export const searchDomainsInput = z.object({
  query: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Type a name.")
    .max(253)
    .transform((value) =>
      value
        .replace(/^https?:\/\//, "")
        .replace(/^www\./, "")
        .replace(/\/.*$/, ""),
    )
    .refine(
      (value) => /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(value),
      "Use letters, digits and hyphens.",
    )
    .describe(
      'A name like "combobulator" (Orbit tries popular endings) or a full domain like "combobulator.app".',
    ),
});

// The names a search query checks: the query itself when it has a dot, plus the popular TLDs.
export function searchCandidates(query: string) {
  const [label = "", ...rest] = query.split(".");
  const exact = rest.length > 0 ? [query] : [];
  const popular = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(label)
    ? POPULAR_TLDS.map((tld) => `${label}.${tld}`)
    : [];
  return [...new Set([...exact, ...popular])];
}

export const purchaseDomainInput = z.object({
  domain: zoneNameSchema
    .refine(
      (name) => name.split(".").length === 2,
      "Buy the domain itself, e.g. example.com, not a subdomain.",
    )
    .describe(
      "The domain to buy, e.g. combobulator.app. Check search_domains first.",
    ),
  autoRenew: z
    .boolean()
    .default(true)
    .describe("Renew every year by charging the card. Default true."),
});

export const setAutoRenewInput = z.object({
  registrationId: z.uuid().describe("The Orbit ID of the domain registration."),
  autoRenew: z.boolean(),
});

export const renewDomainInput = z.object({
  registrationId: z.uuid().describe("The Orbit ID of the domain registration."),
});

export const suspendDomainInput = z.object({
  registrationId: z.uuid(),
  reason: z.string().trim().min(3).max(500),
});

export const DOMAIN_OPERATIONS = [
  "domain.purchase",
  "domain.renew",
  "domain.set_auto_renew",
] as const;

export const planDomainInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("domain.purchase"),
    input: purchaseDomainInput,
  }),
  z.object({ operation: z.literal("domain.renew"), input: renewDomainInput }),
  z.object({
    operation: z.literal("domain.set_auto_renew"),
    input: setAutoRenewInput,
  }),
]);

// The plain progress steps the buy dialog shows, from the order and registration state.
export const PURCHASE_STEPS = [
  { key: "charged", label: "Card charged" },
  { key: "registering", label: "Registering" },
  { key: "nameservers", label: "Nameservers set" },
  { key: "active", label: "Active" },
] as const;

const PAID_DOMAIN_OPERATIONS = new Set(["domain.purchase", "domain.renew"]);

// True when the plan charges a domain payment, which the browser authorizes before confirm.
export function planNeedsPayment(plan: {
  operation: string;
  cost: { oneOffCents?: number };
  steps: readonly { operation: string }[] | null;
}) {
  if ((plan.cost.oneOffCents ?? 0) <= 0) return false;
  return plan.steps
    ? plan.steps.some((step) => PAID_DOMAIN_OPERATIONS.has(step.operation))
    : PAID_DOMAIN_OPERATIONS.has(plan.operation);
}

// The buy dialog's own contact state: plain strings, so inputs stay controlled.
export interface ContactFormValues {
  kind: "person" | "organisation";
  name: string;
  organisation: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  postalCode: string;
  state: string;
  country: string;
  registryCode: string;
  vatNumber: string;
}

export function contactFormValues(
  contact: DomainContact | null,
): ContactFormValues {
  return {
    kind: contact?.kind ?? "person",
    name: contact?.name ?? "",
    organisation: contact?.organisation ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone.replace(".", " ") ?? "",
    street: contact?.street ?? "",
    city: contact?.city ?? "",
    postalCode: contact?.postalCode ?? "",
    state: contact?.state ?? "",
    country: contact?.country ?? "",
    registryCode: contact?.registryCode ?? "",
    vatNumber: contact?.vatNumber ?? "",
  };
}

// Checks the form against the schema and every TLD's rules. Problems are keyed by field.
export function validateContactForm(
  values: ContactFormValues,
  tlds: readonly string[],
):
  | { ok: true; contact: DomainContact }
  | { ok: false; problems: ContactProblems } {
  const parsed = domainContactInput.safeParse(values);
  if (!parsed.success) {
    const problems: ContactProblems = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === "string" && !(key in problems)) {
        problems[key as ContactField] = issue.message;
      }
    }
    return { ok: false, problems };
  }
  const problems = Object.assign(
    {},
    ...tlds.map((tld) => contactProblemsFor(tld, parsed.data)),
  ) as ContactProblems;
  return Object.keys(problems).length > 0
    ? { ok: false, problems }
    : { ok: true, contact: parsed.data };
}
