import { createFileRoute } from "@tanstack/react-router";
import { DocsIndexPage } from "~/features/docs/components/DocsIndexPage";

export const Route = createFileRoute("/_app/docs/")({
  head: () => ({ meta: [{ title: "Docs · Soroi Monitor" }] }),
  component: DocsIndexPage,
});
