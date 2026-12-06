import { createFileRoute } from "@tanstack/react-router";
import { PrivacyPage } from "~/features/legal/components/PrivacyPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy · Soroi Time" }] }),
  component: PrivacyPage,
});
