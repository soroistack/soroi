import { createFileRoute } from "@tanstack/react-router";
import { EmptyChat } from "~/features/personal/components/EmptyChat";

export const Route = createFileRoute("/personal/")({
  head: () => ({ meta: [{ title: "Personal · Soroi Chat" }] }),
  component: EmptyChat,
});
