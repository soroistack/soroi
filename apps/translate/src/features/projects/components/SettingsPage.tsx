import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { SetupGuide } from "~/features/api-tokens/components/SetupGuide";
import { TokenSettings } from "~/features/api-tokens/components/TokenSettings";
import { OverlaySetup } from "~/features/overlay/components/OverlaySetup";
import { LocaleSettings } from "~/features/projects/components/LocaleSettings";
import { ProjectNameForm } from "~/features/projects/components/ProjectNameForm";
import { ImportFiles } from "~/features/sync/components/ImportFiles";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$project/settings");

export function SettingsPage() {
  const trpc = useTRPC();
  const { project: slug } = route.useParams();
  const { baseUrl } = route.useLoaderData();
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 sm:px-8">
      <ProjectNameForm slug={slug} name={project.name} />
      <LocaleSettings project={project} />
      <ImportFiles project={project} />
      <TokenSettings slug={slug} />
      <SetupGuide
        baseUrl={baseUrl}
        slug={slug}
        sourceLocale={project.sourceLocale}
      />
      <OverlaySetup baseUrl={baseUrl} slug={slug} />
    </main>
  );
}
