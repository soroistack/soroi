import type { Blob, Commit, RepoView } from "~/features/browse/browse";
import { useState, useSyncExternalStore } from "react";
import { CodeView } from "~/features/browse/components/CodeView";
import { LastCommitBar } from "~/features/browse/components/LastCommitBar";
import { PathBar } from "~/features/browse/components/PathBar";
import { blameUrl, commitsUrl, rawUrl } from "~/features/browse/urls";
import { formatBytes } from "~/ui/format-bytes";
import { Link } from "~/ui/Link";
import { Markdown } from "~/ui/Markdown";
import { panel } from "~/ui/panel";

const action =
  "flex h-7 cursor-pointer items-center rounded-chip px-2.5 text-caption text-fg-muted transition-colors hover:bg-raised hover:text-fg";

function subscribeHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

export function BlobView({
  repo,
  path,
  blob,
  lastCommit,
}: {
  repo: RepoView;
  path: string;
  blob: Blob;
  lastCommit: Commit | null;
}) {
  // A link to a line, such as a code search hit, needs the numbered source view. The server cannot see the hash.
  const lineLink = useSyncExternalStore(
    subscribeHash,
    () => location.hash.startsWith("#L"),
    () => false,
  );
  const [picked, setPicked] = useState<boolean | null>(null);
  const showSource = picked ?? lineLink;
  const raw = rawUrl(repo, repo.ref, path);
  const markdown = blob.markdown;
  const rendered = markdown !== undefined && !showSource;

  return (
    <div>
      <PathBar
        repo={repo}
        path={path}
        actions={
          <>
            {markdown !== undefined && (
              <button
                type="button"
                className={action}
                onClick={() => setPicked(!showSource)}
              >
                {showSource ? "Preview" : "Source"}
              </button>
            )}
            {blob.kind === "text" && (
              <Link href={blameUrl(repo, repo.ref, path)} className={action}>
                Blame
              </Link>
            )}
            <Link href={commitsUrl(repo, repo.ref, path)} className={action}>
              History
            </Link>
            <a href={raw} className={action}>
              Raw
            </a>
          </>
        }
      />
      <div className={`${panel} overflow-hidden`}>
        {lastCommit && (
          <LastCommitBar repo={repo} commit={lastCommit} path={path} />
        )}
        <div className="border-line text-fg-subtle border-b px-4 py-2 font-mono text-xs sm:px-5">
          {blob.lines ? `${blob.lines.length} lines, ` : ""}
          {formatBytes(blob.size)}
        </div>
        {blob.kind === "text" && rendered && (
          <Markdown html={markdown} className="px-5 py-6 sm:px-8" />
        )}
        {blob.kind === "text" && !rendered && (
          <CodeView lines={blob.lines ?? []} />
        )}
        {blob.kind === "image" && (
          <div className="bg-raised/40 flex justify-center p-6">
            <img
              src={raw}
              alt={path}
              className="rounded-chip max-h-96 max-w-full"
            />
          </div>
        )}
        {(blob.kind === "binary" || blob.kind === "large") && (
          <p className="text-fg-muted px-4 py-12 text-center text-sm">
            {blob.kind === "binary"
              ? "Binary file."
              : "This file is too large to show."}{" "}
            <a href={raw} className="text-accent hover:underline">
              Download it
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
