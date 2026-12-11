import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { EmbedMap } from "~/features/embed/components/EmbedMap";

function EmbedRoute() {
  const { theme } = Route.useSearch();
  return <EmbedMap theme={theme} />;
}

// The phone app's map view. No header, no panels: the app draws its own.
export const Route = createFileRoute("/embed")({
  validateSearch: z.object({ theme: z.enum(["light", "dark"]).optional() }),
  head: () => ({ meta: [{ title: "Soroi Map" }] }),
  component: EmbedRoute,
});
