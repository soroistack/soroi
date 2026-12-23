import { createFileRoute } from "@tanstack/react-router";
import { ThreadEmpty } from "~/features/threads/components/ThreadEmpty";

export const Route = createFileRoute("/_app/mail/_list/")({
  component: ThreadEmpty,
});
