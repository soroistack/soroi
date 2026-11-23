import type { RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { CodeSnippet } from "./CodeSnippet";

export function EmptyRepoPage({ repo }: { repo: RepoContext }) {
  const newRepo = `git init -b main\ngit add .\ngit commit -m "First commit"\ngit remote add origin ${repo.cloneSsh}\ngit push -u origin main`;
  const existing = `git remote add origin ${repo.cloneSsh}\ngit push -u origin --all\ngit push origin --tags`;
  const canPush = repo.role !== "read";
  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-base font-semibold">This repository is empty</h2>
        <p className="mt-1 text-sm text-muted">
          {canPush ? (
            <>
              Push some code to get started. SSH needs a key in{" "}
              <Link href="/settings/keys" className="text-accent hover:underline">
                settings
              </Link>
              . For HTTPS, use an{" "}
              <Link href="/settings/tokens" className="text-accent hover:underline">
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

