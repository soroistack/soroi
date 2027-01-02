import { useMutation } from "@tanstack/react-query";
import { ConfirmSignIn } from "~/features/accounts/components/ConfirmSignIn";
import { accountHref } from "~/features/accounts/suite-links";
import { useRecentSignIn } from "~/features/accounts/use-recent-sign-in";
import { useSuite } from "~/features/accounts/use-suite";
import { CopyBlock } from "~/features/settings/components/CopyBlock";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonClasses } from "~/ui/button-classes";
import { CopyButton } from "~/ui/CopyButton";
import { FormError } from "~/ui/FormError";
import { panel } from "~/ui/panel";
import { SectionHeader } from "~/ui/SectionHeader";

const examples = [
  ["pgit repo list", "your repositories"],
  [
    'pgit mr create --title "Fix login"',
    "open a merge request from the current branch",
  ],
  ["pgit pipeline list", "pipelines of the repository you are in"],
  ["pgit job log 12 --follow", "follow a job log until it ends"],
];

// How to use PlainGit from the terminal, with a fresh token filled in.
export function CliSection({
  baseUrl,
  pgitAvailable,
  platform,
  sourceUrl,
}: {
  baseUrl: string;
  pgitAvailable: boolean;
  platform: string;
  sourceUrl: string;
}) {
  const trpc = useTRPC();
  const suite = useSuite();
  const recentSignIn = useRecentSignIn();
  const create = useMutation(trpc.accessTokens.create.mutationOptions());
  const token = create.data?.token ?? "";
  const t = token || "pgt_YOUR_TOKEN";
  const install = pgitAvailable
    ? `curl -fLo pgit ${baseUrl}/download/pgit\nchmod +x pgit\nsudo mv pgit /usr/local/bin/`
    : sourceUrl
      ? `git clone ${sourceUrl} plaingit\ncargo install --path plaingit/crates/pgit`
      : "# In a checkout of the PlainGit source:\ncargo install --path crates/pgit";

  return (
    <div className="space-y-10">
      <section>
        <SectionHeader
          title="Access token"
          description="The CLI uses an access token. Make one here; it is shown once and fills in the commands below."
        />
        {token || recentSignIn ? (
          <div
            className={`${panel} flex flex-wrap items-center gap-3 p-4 sm:p-5`}
          >
            {token ? (
              <>
                <code className="min-w-0 flex-1 truncate font-mono text-xs">
                  {token}
                </code>
                <CopyButton text={token} label="Copy token" />
                <span className="text-caption text-fg-subtle w-full">
                  Copy it now. You can remove it later in Access tokens.
                </span>
              </>
            ) : (
              <Button
                variant="primary"
                onClick={() => create.mutate({ name: "CLI" })}
                disabled={create.isPending}
              >
                Create a token for the CLI
              </Button>
            )}
            <FormError message={create.error?.message ?? ""} />
          </div>
        ) : (
          <ConfirmSignIn />
        )}
      </section>

      <section className="space-y-4">
        <SectionHeader
          title="CLI"
          description="pgit works like gh: repositories, merge requests, pipelines and job logs from your terminal."
        />
        <p className="text-fg-muted text-sm">
          {pgitAvailable
            ? `Download it for ${platform}:`
            : "This server does not offer a pgit download. Build it from source with Rust:"}
        </p>
        <CopyBlock text={install} />
        <p className="text-fg-muted text-sm">Log in once:</p>
        <CopyBlock text={`pgit login --url ${baseUrl} --token ${t}`} />
        <ul className={`${panel} divide-line divide-y`}>
          {examples.map(([cmd, what]) => (
            <li
              key={cmd}
              className="grid gap-1 px-4 py-2.5 sm:grid-cols-[22rem_1fr] sm:gap-4 sm:px-5"
            >
              <code className="text-fg font-mono text-xs">{cmd}</code>
              <span className="text-caption text-fg-muted">{what}</span>
            </li>
          ))}
        </ul>
      </section>
      {suite ? (
        <section className="space-y-4">
          <SectionHeader
            title="AI agents"
            description="Agents read code, open and merge merge requests, and read pipeline logs through the Soroi MCP. Connect them and choose what they may do in Soroi Account."
          />
          <a
            href={accountHref(suite, "/agents")}
            className={buttonClasses("secondary", "sm")}
          >
            AI agents
          </a>
        </section>
      ) : null}
    </div>
  );
}
