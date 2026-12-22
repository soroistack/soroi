import { createFileRoute } from "@tanstack/react-router";
import { ImportPage } from "~/features/import/components/ImportPage";

export const Route = createFileRoute("/import")({
  head: () => ({ meta: [{ title: "Import issues · Soroi Issues" }] }),
  component: RouteComponent,
});

function RouteComponent() {
  const { workspace } = Route.useRouteContext();
  return <ImportPage key={workspace.id} workspace={workspace} />;
}
