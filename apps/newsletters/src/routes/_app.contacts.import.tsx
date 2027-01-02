import { createFileRoute } from "@tanstack/react-router";
import { ImportPage } from "~/features/contacts/components/ImportPage";

export const Route = createFileRoute("/_app/contacts/import")({
  head: () => ({ meta: [{ title: "Import contacts · Soroi Newsletters" }] }),
  component: ImportPage,
});
