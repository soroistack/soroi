import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "~/features/home/components/HomePage";
import { getHome } from "~/features/home/functions";

export const Route = createFileRoute("/_app/")({
  loader: () => getHome(),
  head: () => ({ meta: [{ title: "Home · Soroi Account" }] }),
  component: HomePage,
});
