import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { SetupGuide } from "~/features/api-tokens/components/SetupGuide";
import { TokenSettings } from "~/features/api-tokens/components/TokenSettings";
import { SettingsSection } from "~/features/projects/components/SettingsSection";
import { connectPrompt } from "~/features/projects/connect-prompt";
import { accountUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";
import { buttonVariants } from "~/ui/button-variants";
import { CodeBlock } from "~/ui/CodeBlock";

const route = getRouteApi("/_app/p/$project/connect");

export function ConnectPage() {
  const trpc = useTRPC();
  const { project: slug } = route.useParams();
  const { baseUrl } = route.useLoaderData();
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );
  const prompt = connectPrompt({
    baseUrl,
    slug,
    locales: project.locales.map((locale) => locale.code),
    sourceLocale: project.sourceLocale,
  });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-title font-medium tracking-tight">
            Connect your app
          </h2>
          <p className="text-fg-muted text-sm">
            Let your AI agent set it up, or do it by hand below. You find these
            steps later in Settings.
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

      <SettingsSection
        title="Set it up with your AI agent"
        description="Do the first two steps yourself, then paste the text into Claude Code or another agent in the app's repo."
      >
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">1. Connect the Soroi MCP</h3>
          <p className="text-caption text-fg-subtle">
            The agent adds and changes texts through it, with your Soroi login.
          </p>
          <a
            href={accountUrl("/agents")}
            className="text-plasma self-start text-sm hover:underline"
          >
            AI agents in Soroi Account
          </a>
        </div>
        <TokenSettings slug={slug} title="2. Make a token for your machine" />
        <p className="text-caption text-fg-subtle -mt-2">
          Put it in the repo's .env.local as TRANSLATE_TOKEN=&lt;token&gt;.
        </p>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">3. Paste this to your agent</h3>
          <CodeBlock code={prompt} label="agent instructions" wrap />
        </div>
      </SettingsSection>

      <SetupGuide
        baseUrl={baseUrl}
        slug={slug}
        sourceLocale={project.sourceLocale}
      />
    </main>
  );
}
