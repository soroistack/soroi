// Setup for server code. It takes the secret key and every product.
import type { Product, ProductsApi } from "./shared.js";
import { DEFAULT_DOMAIN, setupProducts } from "./shared.js";

export type { Product, ProductsApi, Runs, Setup } from "./shared.js";
export { SoroiError } from "./shared.js";

export type ServerOptions<Products extends readonly Product[]> = {
  // The secret key (sk_...) from Soroi Deploy, SDK keys. The public key works too, for errors only.
  key: string | undefined;
  // Where the Soroi apps run: errors.<domain>, issues.<domain>. Change it for a self-hosted Soroi.
  domain?: string;
  environment?: string;
  release?: string;
  use: Products;
};

export function createSoroi<const Products extends readonly Product[]>(
  options: ServerOptions<Products>,
): ProductsApi<Products> {
  return setupProducts(options.use, {
    key: options.key,
    domain: options.domain ?? DEFAULT_DOMAIN,
    environment: options.environment,
    release: options.release,
  }) as ProductsApi<Products>;
}
