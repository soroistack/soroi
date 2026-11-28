import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "~/features/shell/components/AppShell";

export const Route = createFileRoute("/_app")({
  component: AppShell,
});
