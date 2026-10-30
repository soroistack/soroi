import { z } from "zod/v4";

export const INWX_LIVE_URL = "https://api.domrobot.com/jsonrpc/";
export const INWX_OTE_URL = "https://api.ote.domrobot.com/jsonrpc/";

export interface InwxConfig {
  username: string;
  password: string;
  // OT&E is INWX's test system: no real registrations, no charges.
  ote: boolean;
  fetch?: typeof fetch;
}

// An INWX result code outside 1000-1999. The message never holds the password.
export interface InwxError extends Error {
  inwxCode: number;
}

export function inwxCodeOf(error: unknown) {
  return error instanceof Error && "inwxCode" in error
    ? Number((error as InwxError).inwxCode)
    : null;
}

const responseSchema = z.object({
  code: z.number(),
  msg: z.string().optional(),
  reason: z.string().optional(),
  resData: z.unknown().optional(),
});

const AUTH_FAILED = 2200;
const numberish = z.union([z.number(), z.string()]).transform(Number);

const checkSchema = z.object({
  domain: z.array(
    z.object({
      domain: z.string(),
      avail: numberish,
      status: z.string().optional(),
      premium: z.union([z.boolean(), numberish]).optional(),
      price: numberish.optional(),
      renewalPrice: numberish.optional(),
      currency: z.string().optional(),
    }),
  ),
});

const pricesSchema = z.object({
  price: z.array(
    z.object({
      tld: z.string(),
      currency: z.string(),
      createPrice: numberish,
      renewalPrice: numberish,
      transferPrice: numberish.optional(),
    }),
  ),
});

const contactSchema = z.object({ id: numberish });
const createSchema = z
  .object({ roId: numberish.optional(), status: z.string().optional() })
  .loose();
const renewSchema = z.object({ expirationDate: z.string().optional() }).loose();
const transferSchema = z.object({ roId: numberish.optional() }).loose();
const infoSchema = z
  .object({
    domain: z.string(),
    exDate: z.string().optional(),
    // "OK" once the domain is in the account. Transfers show a TRANSFER status until then.
    status: z.string().optional(),
    authCode: z.string().optional(),
    renewalMode: z.string().optional(),
  })
  .loose();
const balanceSchema = z.object({
  available: numberish,
  currency: z.string().default("EUR"),
});

export interface InwxContactInput {
  type: "PERSON" | "ORG";
  name: string;
  org?: string;
  street: string;
  city: string;
  pc: string;
  sp?: string;
  cc: string;
  voice: string;
  email: string;
}

// A small JSON-RPC client for the INWX domrobot API. It logs in on first use and keeps the
// session cookie. A rejected session logs in again once.
export function createInwxClient(config: InwxConfig) {
  const doFetch = config.fetch ?? fetch;
  const url = config.ote ? INWX_OTE_URL : INWX_LIVE_URL;
  let session: string | null = null;
  // Parallel first calls share one login.
  let loggingIn: Promise<void> | null = null;

  async function rpc(method: string, params: Record<string, unknown>) {
    const response = await doFetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(session ? { cookie: session } : {}),
      },
      body: JSON.stringify({ method, params }),
    });
    if (!response.ok) {
      throw new Error(`INWX ${method}: HTTP ${response.status}.`);
    }
    const parsed = responseSchema.parse(await response.json());
    return { parsed, cookie: response.headers.get("set-cookie") };
  }

  async function login() {
    const { parsed, cookie } = await rpc("account.login", {
      user: config.username,
      pass: config.password,
      lang: "en",
    });
    if (parsed.code >= 2000) {
      throw Object.assign(
        new Error(`INWX login failed: ${parsed.msg ?? parsed.code}.`),
        { inwxCode: parsed.code },
      ) satisfies InwxError;
    }
    const match = cookie ? /domrobot=[^;]+/.exec(cookie) : null;
    if (!match) throw new Error("INWX login returned no session.");
    session = match[0];
  }

  async function call<T>(
    schema: z.ZodType<T>,
    method: string,
    params: Record<string, unknown> = {},
    retried = false,
  ): Promise<T> {
    if (!session) {
      loggingIn ??= login().finally(() => {
        loggingIn = null;
      });
      await loggingIn;
    }
    const { parsed } = await rpc(method, params);
    if (parsed.code === AUTH_FAILED && !retried) {
      session = null;
      return call(schema, method, params, true);
    }
    if (parsed.code >= 2000) {
      const reason = parsed.reason ? ` (${parsed.reason})` : "";
      throw Object.assign(
        new Error(`INWX ${method}: ${parsed.msg ?? "refused"}${reason}.`),
        { inwxCode: parsed.code },
      ) satisfies InwxError;
    }
    return schema.parse(parsed.resData ?? {});
  }

  return {
    checkDomains: (domains: string[]) =>
      call(checkSchema, "domain.check", { domain: domains }),

    getPrices: (tlds: string[]) =>
      call(
        pricesSchema,
        "domain.getPrices",
        tlds.length > 0 ? { tld: tlds } : {},
      ),

    createContact: (contact: InwxContactInput) =>
      call(contactSchema, "contact.create", { ...contact }),

    createDomain: (input: {
      domain: string;
      contactId: number;
      nameservers: string[];
      extData?: Record<string, string>;
    }) =>
      call(createSchema, "domain.create", {
        domain: input.domain,
        period: "1Y",
        registrant: input.contactId,
        admin: input.contactId,
        tech: input.contactId,
        billing: input.contactId,
        ns: input.nameservers,
        // Orbit renews by itself after charging the card.
        renewalMode: "AUTOEXPIRE",
        ...(input.extData ? { extData: input.extData } : {}),
      }),

    renewDomain: (input: { domain: string; expiration: string }) =>
      call(renewSchema, "domain.renew", {
        domain: input.domain,
        period: "1Y",
        expiration: input.expiration,
      }),

    updateDomain: (domain: string, changes: Record<string, unknown>) =>
      call(z.object({}).loose(), "domain.update", { domain, ...changes }),

    transferDomain: (input: {
      domain: string;
      authCode: string;
      contactId: number;
    }) =>
      call(transferSchema, "domain.transfer", {
        domain: input.domain,
        authCode: input.authCode,
        registrant: input.contactId,
        admin: input.contactId,
        tech: input.contactId,
        billing: input.contactId,
      }),

    domainInfo: (domain: string) =>
      call(infoSchema, "domain.info", { domain, wide: 1 }),

    accountBalance: () => call(balanceSchema, "accounting.accountBalance"),
  };
}

export type InwxClient = ReturnType<typeof createInwxClient>;
