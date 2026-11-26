import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { InstallBuilder } from "~/components/InstallBuilder";
import { SiteFooter } from "~/components/SiteFooter";
import { SiteHeader } from "~/components/SiteHeader";
import { optionsFromSearch, searchFromOptions, validateInstallSearch } from "~/lib/install-search";
import { SITE_URL } from "~/lib/site";

const TITLE = "Install with AI | @kaaarel/auth";
const DESCRIPTION = "Pick your framework, database and sign-in methods. Get a prompt that a coding agent can follow.";

export const Route = createFileRoute("/install")({
  validateSearch: validateInstallSearch,
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:url", content: `${SITE_URL}/install` },
    ],
  }),
  component: InstallPage,
});

function InstallPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/install" });

  return (
    <>
      <SiteHeader />
      <main id="content" className="mx-auto max-w-6xl px-4 pt-12 pb-20 sm:px-6 lg:pt-16">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Install with AI</h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">
          Pick your setup. Paste the prompt into Claude Code, Cursor or any agent that reads URLs and edits files.
        </p>
        <div className="mt-10">
          <InstallBuilder
            options={optionsFromSearch(search)}
            onChange={(options) => navigate({ search: searchFromOptions(options), replace: true, resetScroll: false })}
          />
        </div>
        <p className="mt-12 max-w-2xl text-muted">
          The prompt sends the agent to{" "}
          <a href="/llms-full.txt" className="link font-mono text-sm text-ink">
            /llms-full.txt
          </a>
          , which has every docs page in one file. More in the{" "}
          <Link to="/docs/$slug" params={{ slug: "install-with-ai" }} className="link text-ink">
            Install with AI
          </Link>{" "}
          docs.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
