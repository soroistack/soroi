import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { SetupGuide } from "~/features/api-tokens/components/SetupGuide";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";

const route = getRouteApi("/_app/p/$project/connect");

export function ConnectPage() {
  const trpc = useTRPC();
  const { project: slug } = route.useParams();
  const { baseUrl } = route.useLoaderData();
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-title font-medium tracking-tight">
            Connect your app
          </h2>
          <p className="text-fg-muted text-sm">
            The translate CLI keeps the repo's language files in sync with Soroi
            Translate. You find these steps later in Settings.
          </p>
        </div>
        <Link
          to="/p/$project"
          params={{ project: slug }}
          className={buttonVariants({ variant: "secondary" })}
        >
          Open the texts
        </Link>
      </div>

      <SetupGuide
        baseUrl={baseUrl}
        slug={slug}
        locales={project.locales.map((locale) => locale.code)}
        sourceLocale={project.sourceLocale}
      />
    </main>
  );
}
