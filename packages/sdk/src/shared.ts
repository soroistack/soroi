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

// The page address without the #fragment. A fragment can hold a key that the server must never see.
export function pageUrl() {
  return location.origin + location.pathname + location.search;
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
    | (Result & { error?: string })
    | null;
  if (!response.ok || !data) {
    throw new SoroiError(
      data?.error ?? `${new URL(url).host} answered ${response.status}.`,
      response.status,
    );
  }
  return data;
}
