import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { AdminSignIn } from "~/features/admin/components/AdminSignIn";
import { getAdminSignIn } from "~/features/admin/operator-guard";

// The superadmin's own sign-in: Google only. No other page links here.
export const Route = createFileRoute("/admin/sign-in")({
  staticData: { shell: false },
  validateSearch: z.object({ error: z.string().optional().catch(undefined) }),
  head: () => ({
    meta: [
      { title: "Sign in · Orbit" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  loader: () => getAdminSignIn(),
  component: RouteComponent,
});

function RouteComponent() {
  const methods = Route.useLoaderData();
  const { error } = Route.useSearch();
  return <AdminSignIn {...methods} error={error} />;
}
