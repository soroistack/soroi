declare module "virtual:docs-index" {
  export const docs: { slug: string; title: string; description: string }[];
  export const errorCodes: { code: string; when: string }[];
}

declare module "virtual:docs-content" {
  export const pages: {
    slug: string;
    title: string;
    description: string;
    raw: string;
    body: string;
    html: string;
    headings: { id: string; text: string; depth: number }[];
  }[];
}

declare module "virtual:snippets" {
  export const snippets: Record<string, { file: string; html: string }>;
}
