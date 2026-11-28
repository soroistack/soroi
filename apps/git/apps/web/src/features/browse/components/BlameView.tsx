import type { BlameChunk, RepoView } from "~/features/browse/browse";
import { PathBar } from "~/features/browse/components/PathBar";
import { blobUrl, commitUrl, shortSha } from "~/features/browse/urls";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";
import { RelativeTime } from "~/ui/RelativeTime";

export function BlameView({
  repo,
  path,
  chunks,
}: {
  repo: RepoView;
  path: string;
  chunks: BlameChunk[];
}) {
  return (
    <div>
      <PathBar
        repo={repo}
        path={path}
        actions={
          <Link
            href={blobUrl(repo, repo.ref, path)}
            className="rounded-chip text-caption text-fg-muted hover:bg-raised hover:text-fg flex h-7 items-center px-2.5 transition-colors"
          >
            Normal view
          </Link>
        }
      />
      <div className={`${panel} overflow-x-auto font-mono text-xs leading-5`}>
        <table className="w-full border-collapse">
          <tbody>
            {chunks.map((c) =>
              c.lines.map((html, i) => (
                <tr
                  key={c.startLine + i}
                  id={`L${c.startLine + i}`}
                  className={`target:bg-accent/15 ${i === 0 ? "border-line border-t first:border-t-0" : ""}`}
                >
                  <td className="border-line bg-raised/30 w-64 max-w-64 border-r px-3 align-top font-sans">
                    {i === 0 && (
                      <div className="flex items-center gap-2 py-0.5">
                        <Link
                          href={commitUrl(repo, c.sha)}
                          className="text-fg-muted hover:text-fg min-w-0 flex-1 truncate"
                          title={c.subject}
                        >
                          {c.subject}
                        </Link>
                        <span className="text-fg-subtle shrink-0">
                          <RelativeTime unix={c.authorDate} />
                        </span>
                      </div>
                    )}
                    {i === 1 && (
                      <div className="text-fg-subtle truncate">
                        {c.author} ·{" "}
                        <span className="font-mono">{shortSha(c.sha)}</span>
                      </div>
                    )}
                  </td>
                  <td className="text-fg-subtle w-px px-3 text-right align-top select-none">
                    {c.startLine + i}
                  </td>
                  <td
                    className="code text-fg pr-4 whitespace-pre"
                    dangerouslySetInnerHTML={{ __html: html || " " }}
                  />
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
