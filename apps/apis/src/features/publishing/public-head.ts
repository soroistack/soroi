import { publicUrl } from "~/features/publishing/public-url";

/** The head of a public page. A preview stays out of search engines. */
export function publicHead(page: {
  title: string;
  description?: string;
  path: string;
  preview: boolean;
}) {
  const url = publicUrl(page.path);
  const description = page.description?.split("\n")[0]?.slice(0, 200);
  return {
    meta: [
      { title: page.title },
      { property: "og:title", content: page.title },
      { property: "og:type", content: "website" },
      { property: "og:url", content: url },
      ...(description
        ? [
            { name: "description", content: description },
            { property: "og:description", content: description },
          ]
        : []),
      ...(page.preview ? [{ name: "robots", content: "noindex" }] : []),
    ],
    links: [{ rel: "canonical", href: url }],
  };
}
