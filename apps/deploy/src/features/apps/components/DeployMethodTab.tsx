import type { SourceMode } from "~/features/apps/apps";
import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CiSetup } from "~/features/apps/components/CiSetup";
import { DeployFlow } from "~/features/apps/components/DeployFlow";
import { DeployTokenReveal } from "~/features/apps/components/DeployTokenReveal";
import { SourceSwitch } from "~/features/apps/components/SourceSwitch";
import { OptionTile } from "~/features/servers/components/OptionTile";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Card } from "~/ui/Card";

const METHODS: {
  mode: SourceMode;
  title: string;
  summary: string;
  needs: string;
  goodFor: string;
}[] = [
  {
    mode: "git",
    title: "Soroi builds it",
    summary:
      "Push to GitHub or GitLab. Soroi Deploy builds the image on the app's server and runs it.",
    needs: "A connected repository. Nothing else.",
    goodFor: "Most apps.",
  },
  {
    mode: "image",
    title: "Your CI builds it",
    summary:
      "GitHub Actions or GitLab CI builds the image and pushes it to a registry: GitHub, GitLab or Docker Hub. Soroi Deploy pulls it and runs it.",
    needs:
      "A deploy token, a workflow file, and a registry login if the image is private.",
    goodFor:
      "Apps too heavy to build on the server, or images you build anyway.",
  },
];

// How the app gets a new version: built by Soroi Deploy from git, or built by the user's CI.
export function DeployMethodTab({ app }: { app: AppDetailData }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.apps.ciSnippets.queryOptions({ appId: app.id }),
  );
  const [selected, setSelected] = useState<SourceMode>(app.sourceMode);
  // A token made by the switch or by step 2, shown this once.
  const [token, setToken] = useState<string | null>(null);
  const method = METHODS.find((entry) => entry.mode === selected);
  const current = selected === app.sourceMode;

  return (
    <div className="flex flex-col gap-4">
      <div
        role="radiogroup"
        aria-label="Deploy method"
        className="grid gap-3 md:grid-cols-2"
      >
        {METHODS.map((entry) => (
          <OptionTile
            key={entry.mode}
            selected={selected === entry.mode}
            onSelect={() => setSelected(entry.mode)}
            className="gap-2 p-4"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-fg text-base font-semibold">
                {entry.title}
              </span>
              {entry.mode === app.sourceMode ? (
                <Badge tone="ion">current</Badge>
              ) : null}
            </span>
            <span className="text-fg-muted text-sm">{entry.summary}</span>
            <span className="text-sm">
              <span className="text-fg font-medium">You need: </span>
              <span className="text-fg-muted">{entry.needs}</span>
            </span>
            <span className="text-sm">
              <span className="text-fg font-medium">Good for: </span>
              <span className="text-fg-muted">{entry.goodFor}</span>
            </span>
          </OptionTile>
        ))}
      </div>

      {current ? null : (
        <Card
          title={`Switch to "${method?.title}"`}
          description="Env vars, databases, domains and deploy history stay. Nothing restarts now: the running version serves until the next deploy."
        >
          <ManagersOnly note="Only owners and admins can switch the deploy method.">
            <SourceSwitch app={app} onToken={setToken} />
          </ManagersOnly>
        </Card>
      )}

      {current && app.sourceMode === "git" ? (
        <Card
          title="How a deploy runs"
          description="Nothing to set up here. Every push deploys."
        >
          <DeployFlow
            steps={[
              `Push to ${app.git?.branch ?? app.branch ?? "main"}`,
              "Soroi Deploy builds on the app's server",
              "New version goes live",
            ]}
          />
          <p className="text-fg-muted text-sm">
            {app.git?.repo ? (
              <>
                Repository{" "}
                <span className="text-fg font-mono">{app.git.repo}</span>.{" "}
              </>
            ) : null}
            Build mode, Dockerfile and build command are in{" "}
            <Link
              to="/apps/$appId"
              params={{ appId: app.id }}
              search={{ tab: "settings" }}
              className="text-fg underline underline-offset-2"
            >
              Settings
            </Link>
            .
          </p>
        </Card>
      ) : null}

      {current && app.sourceMode === "image" ? (
        <Card
          title="Set up your CI"
          description="Do these once. After that every push deploys by itself."
        >
          <DeployFlow
            steps={[
              `Push to ${app.branch ?? "main"}`,
              "Your CI builds the image",
              "Pushes it to the registry",
              "Calls Soroi Deploy",
              "The server pulls and runs it",
            ]}
          />
          <CiSetup
            app={app}
            snippets={data.snippets}
            token={token}
            onToken={setToken}
          />
        </Card>
      ) : null}

      {!current && token ? <DeployTokenReveal token={token} /> : null}
    </div>
  );
}
