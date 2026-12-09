import { createFileRoute } from "@tanstack/react-router";

// The chat widget on a page of its own, for links from apps and e-mails. widget.js fills the page.
export const Route = createFileRoute("/chat/$key")({
  head: ({ params }) => ({
    meta: [{ title: "Chat · Soroi Support" }],
    scripts: [
      {
        src: "/widget.js",
        defer: true,
        "data-key": params.key,
        "data-mode": "page",
      },
    ],
  }),
  component: () => (
    <noscript>
      The chat needs JavaScript. Turn it on and load the page again.
    </noscript>
  ),
});
