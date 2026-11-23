import { useState } from "react";
import type { PageOf } from "../app/types";
import { Link } from "../ui/Link";
import { formatBytes } from "../ui/time";
import { CodeView } from "./CodeView";
import { LastCommitBar } from "./LastCommitBar";
import { PathBar } from "./PathBar";
import { blameUrl, commitsUrl, rawUrl } from "./urls";

const action = "flex h-7 items-center rounded-md px-2 text-xs text-muted hover:bg-hover hover:text-fg";

export function BlobPage({ page }: { page: PageOf<"blob"> }) {
  const { repo } = page;
  const { path, blob, lastCommit } = page.data;
  const [showSource, setShowSource] = useState(false);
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
      <div className="overflow-hidden rounded-lg border border-line bg-panel">
        {lastCommit && <LastCommitBar repo={repo} commit={lastCommit} path={path} />}
        <div className="border-b border-line px-4 py-1.5 text-xs text-faint">
          {blob.lines ? `${blob.lines.length} lines, ` : ""}
          {formatBytes(blob.size)}
        </div>
        {blob.kind === "text" && rendered && <div className="markdown px-6 py-5 text-sm" dangerouslySetInnerHTML={{ __html: blob.markdown! }} />}
        {blob.kind === "text" && !rendered && <CodeView lines={blob.lines ?? []} />}
        {blob.kind === "image" && (
          <div className="flex justify-center bg-raised p-6">
            <img src={raw} alt={path} className="max-h-96 max-w-full" />
          </div>
        )}
        {(blob.kind === "binary" || blob.kind === "large") && (
          <p className="px-4 py-10 text-center text-sm text-muted">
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
