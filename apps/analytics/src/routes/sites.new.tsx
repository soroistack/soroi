import { createFileRoute } from "@tanstack/react-router";
import { requireViewer } from "~/features/accounts/session";
import { NewSiteForm } from "~/features/sites/components/NewSiteForm";

export const Route = createFileRoute("/sites/new")({
  beforeLoad: ({ location }) =>
    requireViewer({ data: { next: location.href } }),
  head: () => ({ meta: [{ title: "Add an app · Soroi Analytics" }] }),
  component: NewSiteForm,
});
