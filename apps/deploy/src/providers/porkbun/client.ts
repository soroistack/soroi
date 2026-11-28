import { z } from "zod/v4";

export const PORKBUN_DEFAULT_BASE_URL = "https://api.porkbun.com/api/json/v3";

export interface PorkbunConfig {
  apiKey: string;
  secretKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

// A Porkbun error with its stable code, e.g. INSUFFICIENT_FUNDS. The message never holds the keys.
export interface PorkbunError extends Error {
  porkbunCode: string;
  httpStatus: number;
}

export function porkbunCodeOf(error: unknown) {
  return error instanceof Error && "porkbunCode" in error
    ? String((error as PorkbunError).porkbunCode)
    : null;
}

const priceText = z.union([z.string(), z.number()]).transform(String);

const checkResponseSchema = z.object({
  avail: z.string(),
  type: z.string().optional(),
  price: priceText.optional(),
  regularPrice: priceText.optional(),
  premium: z.string().optional(),
  minDuration: z.number().optional(),
  additional: z
    .object({
      renewal: z.object({ price: priceText.optional() }).partial().optional(),
      transfer: z.object({ price: priceText.optional() }).partial().optional(),
    })
    .partial()
    .optional(),
});

export type PorkbunCheck = z.infer<typeof checkResponseSchema>;

const pricingSchema = z.object({
  pricing: z.record(
    z.string(),
    z.object({
      registration: priceText,
      renewal: priceText,
      transfer: priceText.optional(),
    }),
  ),
  unsupported: z.array(z.string()).optional(),
});

const bulkCheckSchema = z.object({
  domains: z.record(z.string(), checkResponseSchema),
  unresolved: z.array(z.string()).optional(),
  invalid: z.array(z.unknown()).optional(),
});

const createSchema = z.object({
  domain: z.string().optional(),
  cost: z.number().optional(),
  orderId: z.number().optional(),
  balance: z.number().optional(),
  dryRun: z.boolean().optional(),
  wouldSucceed: z.boolean().optional(),
});

const renewSchema = z.object({
  expirationDate: z.string().optional(),
  cost: z.number().optional(),
  orderId: z.number().optional(),
});

const transferSchema = z.object({
  orderId: z.number().optional(),
  transferId: z.number().optional(),
});

// NEW, INIT, PENDINGAUTH, PENDINGSUBMIT, PENDINGTRANSFER, PENDINGDNS, DONE or CANCELED.
const getTransferSchema = z.object({
  transfer: z
    .object({
      status: z.string(),
      statusDescription: z.string().optional(),
    })
    .loose(),
});

const domainSchema = z.object({
  domain: z.object({
    domain: z.string(),
    status: z.string().optional(),
    expireDate: z.string().optional(),
    autoRenew: z.union([z.number(), z.string()]).optional(),
  }),
});

const balanceSchema = z.object({ balance: z.number() });

const errorSchema = z.object({
  status: z.literal("ERROR"),
  code: z.string().optional(),
  message: z.string().optional(),
});

export interface PorkbunContact {
  firstName: string;
  lastName: string;
  organization: string;
  address1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  phoneCountryCode: string;
  email: string;
}

// A small client for the Porkbun v3 JSON API. Keys go in headers, never in URLs or errors.
export function createPorkbunClient(config: PorkbunConfig) {
  const doFetch = config.fetch ?? fetch;
  const baseUrl = (config.baseUrl ?? PORKBUN_DEFAULT_BASE_URL).replace(
    /\/$/,
    "",
  );

  async function call<T>(
    schema: z.ZodType<T>,
    path: string,
    options: {
      method?: "GET" | "POST";
      body?: Record<string, unknown>;
      idempotencyKey?: string;
    } = {},
  ): Promise<T> {
    const method = options.method ?? "POST";
    const headers: Record<string, string> = {
      accept: "application/json",
      "X-API-Key": config.apiKey,
      "X-Secret-API-Key": config.secretKey,
    };
    if (method === "POST") headers["content-type"] = "application/json";
    if (options.idempotencyKey) {
      headers["Idempotency-Key"] = options.idempotencyKey;
    }
    const response = await doFetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(options.body ?? {}) : undefined,
    });
    const json: unknown = await response.json().catch(() => null);
    const failed = errorSchema.safeParse(json);
    if (!response.ok || failed.success) {
      const code = failed.success ? (failed.data.code ?? "ERROR") : "HTTP";
      const message = failed.success
        ? (failed.data.message ?? "Porkbun refused the request.")
        : `Porkbun answered HTTP ${response.status}.`;
      const error = new Error(`Porkbun ${path.split("/")[1]}: ${message}`);
      throw Object.assign(error, {
        porkbunCode: code,
        httpStatus: response.status,
      }) satisfies PorkbunError;
    }
    return schema.parse(json);
  }

  const encoded = (domain: string) => encodeURIComponent(domain);

  return {
    // Public prices in USD for the given TLDs, or all of them.
    getPricing: (tlds: string[]) =>
      call(pricingSchema, "/pricing/get", {
        body: tlds.length > 0 ? { tlds } : {},
      }),

    // At most 25 names per call.
    checkDomains: (domains: string[]) =>
      call(bulkCheckSchema, "/domain/checkDomain", { body: { domains } }),

    // cost is in US cents and must equal the current price. dryRun previews without buying.
    createDomain: (input: {
      domain: string;
      costCents: number;
      dryRun?: boolean;
      idempotencyKey?: string;
    }) =>
      call(createSchema, `/domain/create/${encoded(input.domain)}`, {
        body: {
          cost: input.costCents,
          agreeToTerms: "yes",
          whoisPrivacy: true,
          ...(input.dryRun ? { dryRun: true } : {}),
        },
        idempotencyKey: input.idempotencyKey,
      }),

    renewDomain: (input: {
      domain: string;
      costCents: number;
      dryRun?: boolean;
      idempotencyKey?: string;
    }) =>
      call(renewSchema, `/domain/renew/${encoded(input.domain)}`, {
        body: {
          cost: input.costCents,
          ...(input.dryRun ? { dryRun: true } : {}),
        },
        idempotencyKey: input.idempotencyKey,
      }),

    transferDomain: (input: {
      domain: string;
      authCode: string;
      costCents: number;
      idempotencyKey?: string;
    }) =>
      call(transferSchema, `/domain/transfer/${encoded(input.domain)}`, {
        body: { authCode: input.authCode, cost: input.costCents },
        idempotencyKey: input.idempotencyKey,
      }),

    // The newest transfer record of the domain.
    getTransfer: (domain: string) =>
      call(getTransferSchema, `/domain/getTransfer/${encoded(domain)}`, {
        method: "GET",
      }),

    getDomain: (domain: string) =>
      call(domainSchema, `/domain/get/${encoded(domain)}`, { method: "GET" }),

    updateAutoRenew: (domain: string, on: boolean) =>
      call(z.object({}).loose(), `/domain/updateAutoRenew/${encoded(domain)}`, {
        body: { status: on ? "on" : "off" },
      }),

    updateNameservers: (domain: string, nameservers: string[]) =>
      call(z.object({}).loose(), `/domain/updateNs/${encoded(domain)}`, {
        body: { ns: nameservers },
      }),

    // One contact for all four roles: the registrant owns the domain.
    updateContacts: (
      domain: string,
      contact: PorkbunContact,
      idempotencyKey?: string,
    ) =>
      call(z.object({}).loose(), `/domain/updateContacts/${encoded(domain)}`, {
        body: { contact },
        idempotencyKey,
      }),

    // Prepaid credit in US cents.
    getBalance: () =>
      call(balanceSchema, "/account/balance", { method: "GET" }),
  };
}

export type PorkbunClient = ReturnType<typeof createPorkbunClient>;
