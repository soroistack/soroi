// Setup for browser code. It takes the public key and only products that are safe in a bundle.
import type { Product, ProductsApi } from "./shared.js";
import { DEFAULT_DOMAIN, setupProducts } from "./shared.js";

export type { Product, ProductsApi, Runs, Setup } from "./shared.js";

// A secret key literal turns into this text, so the type error says what is wrong.
export type PublicKey<Key extends string> = Key extends `sk_${string}`
  ? "This is the secret key. Client code takes the public key (pk_...)."
  : Key;

export type ClientOptions<
  Products extends readonly Product<string, unknown, "anywhere">[],
  Key extends string,
> = {
  // The public key (pk_...) from Soroi Account. It is safe in a bundle.
  publicKey: (Key & PublicKey<Key>) | undefined;
  // Where the Soroi apps run: monitor.<domain>, analytics.<domain>. Change it for a self-hosted Soroi.
  domain?: string;
  environment?: string;
  release?: string;
  // Only browser-safe products. email() and issues() are a type error here.
  use: Products;
};

export function createSoroi<
  const Products extends readonly Product<string, unknown, "anywhere">[],
  Key extends string,
>(options: ClientOptions<Products, Key>): ProductsApi<Products> {
  const key = options.publicKey;
  if (key?.startsWith("sk_")) {
    throw new Error(
      "[soroi] createSoroi from @soroi/sdk/client got the secret key. Use the public key (pk_...) in client code.",
    );
  }
  for (const product of options.use) {
    if (product.runs !== "anywhere") {
      throw new Error(
        `[soroi] ${product.name} needs the secret key. Use it from @soroi/sdk/server.`,
      );
    }
  }
  return setupProducts(options.use, {
    key,
    domain: options.domain ?? DEFAULT_DOMAIN,
    environment: options.environment,
    release: options.release,
  }) as ProductsApi<Products>;
}
