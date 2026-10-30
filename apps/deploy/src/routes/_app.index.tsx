import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { HomeHero } from "~/features/home/components/HomeHero";
import { QuickLaunch } from "~/features/home/components/QuickLaunch";
import { YourSetup } from "~/features/home/components/YourSetup";
import { LandingPage } from "~/features/landing/components/LandingPage";
import { landingHead } from "~/features/landing/landing-head";
import { cleanLaunchPrompt } from "~/features/landing/prompt-handoff";
import { usePromptHandoff } from "~/features/landing/use-prompt-handoff";

// Signed-in: Quick launch. Signed-out: the public landing page, at the same URL.
export const Route = createFileRoute("/_app/")({
  validateSearch: z.object({
    prompt: z
      .unknown()
      .optional()
      .transform((value) => cleanLaunchPrompt(value) ?? undefined),
  }),
  loader: async ({ context }) => {
    const { queryClient, trpc, user } = context;
    if (!user) return { landing: true };
    await Promise.all([
      queryClient.ensureQueryData(trpc.locations.list.queryOptions()),
      queryClient.ensureQueryData(trpc.home.setup.queryOptions()),
      queryClient.ensureQueryData(trpc.servers.list.queryOptions()),
      queryClient.ensureQueryData(trpc.sshKeys.list.queryOptions()),
      queryClient.ensureQueryData(trpc.databases.list.queryOptions()),
      queryClient.ensureQueryData(trpc.volumes.list.queryOptions()),
      queryClient.ensureQueryData(trpc.storageBoxes.list.queryOptions()),
      // Prices come from Hetzner. Without them the cards show a notice, not an error page.
      queryClient
        .ensureQueryData(trpc.projects.launchOptions.queryOptions())
        .catch(() => undefined),
    ]);
    return { landing: false };
  },
  head: ({ loaderData }) => (loaderData?.landing ? landingHead() : {}),
  component: RouteComponent,
});

function RouteComponent() {
  const { user } = Route.useRouteContext();
  const { prompt } = Route.useSearch();
  usePromptHandoff(user ? prompt : undefined);

  if (!user) return <LandingPage prompt={prompt} />;

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <HomeHero />
      <QuickLaunch />
      <YourSetup />
    </main>
  );
}
