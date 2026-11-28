import { z } from "zod/v4";

// "https://www.Shop.ee/path" → "shop.ee". The ingest endpoint compares page hosts with this.
export function normalizeDomain(raw: string) {
  const trimmed = raw.trim().toLowerCase();
  const withoutScheme = trimmed.replace(/^[a-z]+:\/\//, "");
  const host = withoutScheme.split(/[/?#]/)[0] ?? "";
  return host.replace(/^www\./, "").replace(/:\d+$/, "");
}

const domainPattern = /^(?=.{1,253}$)([a-z0-9-]+\.)+[a-z0-9-]{2,}$/;

export const siteInput = z.object({
  name: z.string().trim().min(1, "Give the app a name").max(60),
  domain: z
    .string()
    .transform(normalizeDomain)
    .refine(
      (value) => domainPattern.test(value),
      "Enter a domain like shop.ee",
    ),
  tag: z.string().trim().max(30).default(""),
});

export type SiteInput = z.infer<typeof siteInput>;

export function snippet(baseUrl: string, siteId: string) {
  return `<script defer data-site="${siteId}" src="${baseUrl}/script.js"></script>`;
}
