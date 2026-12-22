import { createFileRoute } from "@tanstack/react-router";
import { ImportPage } from "~/features/import/components/ImportPage";

export const Route = createFileRoute("/_app/import/")({
  head: () => ({ meta: [{ title: "Bring your data · Soroi Account" }] }),
  component: ImportPage,
});
