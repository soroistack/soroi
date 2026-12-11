import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { SetupGuide } from "~/features/api-tokens/components/SetupGuide";
import { OverlaySetup } from "~/features/overlay/components/OverlaySetup";
import { LocaleSettings } from "~/features/projects/components/LocaleSettings";
import { ProjectNameForm } from "~/features/projects/components/ProjectNameForm";
import { SettingsSection } from "~/features/projects/components/SettingsSection";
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
    <main className="divide-line mx-auto flex w-full max-w-3xl flex-col divide-y px-4 py-6 sm:px-8">
      <ProjectNameForm slug={slug} name={project.name} />
      <LocaleSettings project={project} />
      <ImportFiles project={project} />
      <SettingsSection
        title="Connect the repo"
        description="The translate CLI keeps the repo's language files in sync with Soroi Translate."
      >
        <SetupGuide
          baseUrl={baseUrl}
          slug={slug}
          locales={project.locales.map((locale) => locale.code)}
          sourceLocale={project.sourceLocale}
        />
      </SettingsSection>
      <OverlaySetup baseUrl={baseUrl} slug={slug} />
    </main>
  );
}
