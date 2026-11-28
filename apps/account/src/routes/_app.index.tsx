import { createFileRoute } from "@tanstack/react-router";
import { AppsPage } from "~/features/apps/components/AppsPage";

export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: "Your apps · Soroi Account" }] }),
  component: AppsPage,
});
