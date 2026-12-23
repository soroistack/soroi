import { createFileRoute } from "@tanstack/react-router";
import { MonitorsPage } from "~/features/monitors/components/MonitorsPage";

export const Route = createFileRoute("/_app/_uptime/monitors/")({
  head: () => ({ meta: [{ title: "Monitors · Soroi Monitor" }] }),
  component: MonitorsPage,
});
