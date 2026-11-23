import { useState } from "react";
import type { PageOf } from "../app/types";
import { Link } from "../ui/Link";
import { Markdown } from "../ui/Markdown";
import { panel } from "../ui/panel";
import { formatBytes } from "../ui/time";
import { CodeView } from "./CodeView";
import { LastCommitBar } from "./LastCommitBar";
import { PathBar } from "./PathBar";
import { blameUrl, commitsUrl, rawUrl } from "./urls";

const action = "flex h-7 cursor-pointer items-center rounded-chip px-2.5 text-caption text-fg-muted transition-colors hover:bg-raised hover:text-fg";

export function BlobPage({ page }: { page: PageOf<"blob"> }) {
  const { repo } = page;
  const { path, blob, lastCommit } = page.data;
  // A link to a line, such as a code search hit, needs the numbered source view.
  const [showSource, setShowSource] = useState(() => location.hash.startsWith("#L"));
  const raw = rawUrl(repo, repo.ref, path);
  const rendered = blob.markdown !== undefined && !showSource;

  return (
    <div>
      <PathBar
        repo={repo}
        path={path}
        actions={
          <>
            {blob.markdown !== undefined && (
              <button className={action} onClick={() => setShowSource((s) => !s)}>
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
        {lastCommit && <LastCommitBar repo={repo} commit={lastCommit} path={path} />}
        <div className="border-b border-line px-4 py-2 font-mono text-xs text-fg-subtle sm:px-5">
          {blob.lines ? `${blob.lines.length} lines, ` : ""}
          {formatBytes(blob.size)}
        </div>
        {blob.kind === "text" && rendered && <Markdown html={blob.markdown!} className="px-5 py-6 sm:px-8" />}
        {blob.kind === "text" && !rendered && <CodeView lines={blob.lines ?? []} />}
        {blob.kind === "image" && (
          <div className="flex justify-center bg-raised/40 p-6">
            <img src={raw} alt={path} className="max-h-96 max-w-full rounded-chip" />
          </div>
        )}
        {(blob.kind === "binary" || blob.kind === "large") && (
          <p className="px-4 py-12 text-center text-sm text-fg-muted">
            {blob.kind === "binary" ? "Binary file." : "This file is too large to show."}{" "}
            <a href={raw} className="text-accent hover:underline">
              Download it
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
