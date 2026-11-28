import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { pages } from "virtual:docs-content";

const link = (page?: (typeof pages)[number]) => (page ? { slug: page.slug, title: page.title } : null);

export const getDoc = createServerFn({ method: "GET" })
  .validator((slug: string) => slug)
  .handler(({ data }) => {
    const index = pages.findIndex((page) => page.slug === data);
    if (index === -1) throw notFound();
    const { slug, title, description, raw, html, headings } = pages[index];
    return { slug, title, description, raw, html, headings, prev: link(pages[index - 1]), next: link(pages[index + 1]) };
  });
