// What createSoroi gives every product: the key and where the Soroi apps run.
export type Setup = {
  key: string | undefined;
  domain: string;
  environment?: string;
  release?: string;
};

// "anywhere" products are safe in a browser bundle. "server" products need the secret key.
export type Runs = "anywhere" | "server";

export type Product<
  Name extends string = string,
  Api = unknown,
  Where extends Runs = Runs,
> = {
  readonly name: Name;
  readonly runs: Where;
  setup: (setup: Setup) => Api;
};

// { errors: ErrorsApi, email: EmailApi } for use: [errors(), email()].
export type ProductsApi<Products extends readonly Product[]> = {
  [Item in Products[number] as Item["name"]]: ReturnType<Item["setup"]>;
};

export const DEFAULT_DOMAIN = "soroi.dev";

export function appUrl(app: string, domain: string) {
  return `https://${app}.${domain}`;
}

// Takes what can be a secret out of every address in the text: the query (a reset token), the #fragment (a share key),
// the id of a share link, unsubscribe link or webhook, and the code of a Soroi Meet call. The utm_ tags stay, because Analytics counts them.
export function cleanAddresses(text: string) {
  return text.replace(
    /((?:https?:\/\/|\/)[^\s"<>?#]*)(\?[^\s"<>#]*)?(#[^\s"<>]*)?/g,
    (_, path: string, query = "") => {
      const tags = query.slice(1).split("&").filter((tag: string) => tag.startsWith("utm_"));
      const shared = path.replace(/\/(s|v|u|hooks)\/[\w-]{20,}/g, "/$1/***");
      const address = isOnMeet(path)
        ? shared.replace(/\/[a-z]{3}-[a-z]{4}-[a-z]{3}(?![\w-])/g, "/***")
        : shared;
      return tags.length > 0 ? `${address}?${tags.join("&")}` : address;
    },
  );
}

function isOnMeet(address: string) {
  const host = /^https?:\/\/([^/]+)/.exec(address)?.[1] ?? globalThis.location?.hostname;
  return host?.startsWith("meet.") ?? false;
}

export function setupProducts(
  products: readonly Product[],
  setup: Setup,
): Record<string, unknown> {
  const apis: Record<string, unknown> = {};
  for (const product of products) {
    if (product.name in apis) {
      throw new Error(`[soroi] "${product.name}" is in use twice.`);
    }
    apis[product.name] = product.setup(setup);
  }
  return apis;
}

// A failed call to a Soroi app. status is the HTTP status, or 0 when the app could not be reached.
export class SoroiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "SoroiError";
    this.status = status;
  }
}

export function requireSecretKey(key: string | undefined, product: string) {
  const trimmed = key?.trim();
  if (!trimmed) {
    throw new SoroiError(
      `[soroi ${product}] No Soroi secret key. Set SOROI_SECRET_KEY.`,
      0,
    );
  }
  if (!trimmed.startsWith("sk_")) {
    throw new SoroiError(
      `[soroi ${product}] ${product} needs the secret key (sk_...), not the public key.`,
      0,
    );
  }
  return trimmed;
}

// Server products send JSON with the secret key and read JSON back.
export async function callApi<Result>(
  url: string,
  key: string,
  body: unknown,
): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new SoroiError(
      `Could not reach ${new URL(url).host}: ${String(error)}`,
      0,
    );
  }
  const data = (await response.json().catch(() => null)) as
    | (Result & { error?: string; message?: string })
    | null;
  if (!response.ok || !data) {
    throw new SoroiError(
      data?.error ?? data?.message ?? `${new URL(url).host} answered ${response.status}.`,
      response.status,
    );
  }
  return data;
}
