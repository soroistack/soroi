import { createFileRoute } from "@tanstack/react-router";
import { ExportPage } from "~/features/export/components/ExportPage";

export const Route = createFileRoute("/_app/p/$postId/export")({
  component: ExportPage,
});
