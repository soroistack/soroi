import { createFileRoute } from "@tanstack/react-router";
import { AdminLayout } from "~/features/admin/components/AdminLayout";
import { requireOperatorPage } from "~/features/admin/operator-guard";

export const Route = createFileRoute("/_app/admin")({
  head: () => ({
    meta: [
      { title: "Superadmin · Orbit" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  beforeLoad: async () => ({ operatorAccess: await requireOperatorPage() }),
  component: AdminLayout,
});
