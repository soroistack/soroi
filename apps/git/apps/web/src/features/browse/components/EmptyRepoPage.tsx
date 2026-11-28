import type { RepoView } from "~/features/browse/browse";
import { CodeSnippet } from "~/features/browse/components/CodeSnippet";
import { Link } from "~/ui/Link";

export function EmptyRepoPage({ repo }: { repo: RepoView }) {
  const remote = repo.cloneSsh || repo.cloneHttp;
  const newRepo = `git init -b main\ngit add .\ngit commit -m "First commit"\ngit remote add origin ${remote}\ngit push -u origin main`;
  const existing = `git remote add origin ${remote}\ngit push -u origin --all\ngit push origin --tags`;
  const canPush = repo.role !== "read";
  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-xl font-medium tracking-tight">
          This repository is empty
        </h2>
        <p className="text-fg-muted text-sm">
          {canPush ? (
            <>
              Push some code to get started. SSH needs a key in{" "}
              <Link
                href="/settings/keys"
                className="text-accent hover:underline"
              >
                settings
              </Link>
              . For HTTPS, use an{" "}
              <Link
                href="/settings/tokens"
                className="text-accent hover:underline"
              >
                access token
              </Link>{" "}
              as the password.
            </>
          ) : (
            "Nothing has been pushed yet."
          )}
        </p>
      </div>
      {canPush && (
        <>
          <CodeSnippet title="Start a new repository" code={newRepo} />
          <CodeSnippet title="Push an existing repository" code={existing} />
        </>
      )}
    </div>
  );
}
