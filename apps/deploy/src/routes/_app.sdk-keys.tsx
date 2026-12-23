import { createFileRoute } from "@tanstack/react-router";
import { SdkKeysPage } from "~/features/sdk-keys/components/SdkKeysPage";

export const Route = createFileRoute("/_app/sdk-keys")({
  head: () => ({ meta: [{ title: "SDK keys · Soroi Deploy" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.sdkKeys.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <SdkKeysPage />
    </main>
  );
}
