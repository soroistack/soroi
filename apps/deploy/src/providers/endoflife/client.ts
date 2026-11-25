import { z } from "zod/v4";

// endoflife.date publishes the latest patch and the end-of-life date of every release line
// (Node 22, PHP 8.3, nginx 1.27, Postgres 17, Ubuntu 24.04 …). Public, no key.

const releaseSchema = z.object({
  name: z.string(),
  isLts: z.boolean().nullish(),
  isEol: z.boolean().nullish(),
  eolFrom: z.string().nullish(),
  latest: z.object({ name: z.string(), date: z.string().nullish() }).nullish(),
});

const productSchema = z.object({
  result: z.object({ releases: z.array(releaseSchema) }),
});

export interface ReleaseLine {
  // "22", "8.3", "1.27", "24.04".
  name: string;
  lts: boolean;
  eol: boolean;
  // ISO day, e.g. "2027-04-30". Null when not announced.
  eolFrom: string | null;
  latest: string | null;
  latestDate: string | null;
}

export interface EndOfLifeClientOptions {
  fetch?: typeof fetch;
  apiBase?: string;
}

const PRODUCT = /^[a-z0-9-]{1,64}$/;

export function createEndOfLifeClient(options: EndOfLifeClientOptions = {}) {
  const doFetch = options.fetch ?? fetch;
  const apiBase = options.apiBase ?? "https://endoflife.date/api/v1";

  async function releaseLines(product: string): Promise<ReleaseLine[]> {
    if (!PRODUCT.test(product)) throw new Error("Invalid product name.");
    const response = await doFetch(`${apiBase}/products/${product}/`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(
        `endoflife.date answered ${response.status} for ${product}.`,
      );
    }
    const parsed = productSchema.parse(await response.json());
    return parsed.result.releases.map((release) => ({
      name: release.name,
      lts: release.isLts === true,
      eol: release.isEol === true,
      eolFrom: release.eolFrom ?? null,
      latest: release.latest?.name ?? null,
      latestDate: release.latest?.date ?? null,
    }));
  }

  return { releaseLines };
}

export type EndOfLifeClient = ReturnType<typeof createEndOfLifeClient>;
