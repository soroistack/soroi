import { createFileRoute, redirect } from "@tanstack/react-router";
import { docs } from "virtual:docs-index";

export const Route = createFileRoute("/docs/")({
  beforeLoad: () => {
    throw redirect({ to: "/docs/$slug", params: { slug: docs[0].slug } });
  },
});
