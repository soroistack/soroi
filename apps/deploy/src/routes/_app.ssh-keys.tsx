import { createFileRoute } from "@tanstack/react-router";
import { SshKeyList } from "~/features/ssh-keys/components/SshKeyList";
import { pageTitle } from "~/features/i18n/page-title";

export const Route = createFileRoute("/_app/ssh-keys")({
  head: () => ({
    meta: [{ title: pageTitle("pageTitles.sshKeys") }],
  }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.sshKeys.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <SshKeyList />
    </main>
  );
}
