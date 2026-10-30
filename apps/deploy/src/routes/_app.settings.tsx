import { createFileRoute } from "@tanstack/react-router";
import { DeleteAccountSettings } from "~/features/accounts/components/DeleteAccountSettings";
import { PasswordSettings } from "~/features/accounts/components/PasswordSettings";
import { ProfileSettings } from "~/features/accounts/components/ProfileSettings";
import { SessionSettings } from "~/features/accounts/components/SessionSettings";
import { WorkspaceSettings } from "~/features/workspaces/components/WorkspaceSettings";
import { PageHeader } from "~/ui/PageHeader";

export const Route = createFileRoute("/_app/settings")({
  head: () => ({ meta: [{ title: "Settings · Orbit" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.workspaces.me.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { user } = Route.useRouteContext();
  // Only "/" lets a signed-out visitor through the _app guard.
  if (!user) return null;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-8">
      <PageHeader title="Settings" description="Your account and workspace." />
      <ProfileSettings key={user.name} name={user.name} email={user.email} />
      <WorkspaceSettings />
      <PasswordSettings />
      <SessionSettings />
      <DeleteAccountSettings />
    </main>
  );
}
