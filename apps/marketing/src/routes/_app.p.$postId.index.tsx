import { createFileRoute } from "@tanstack/react-router";
import { DesignPage } from "~/features/designs/components/DesignPage";

export const Route = createFileRoute("/_app/p/$postId/")({
  component: DesignPage,
});
