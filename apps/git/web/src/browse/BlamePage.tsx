import type { PageOf } from "../app/types";
import { Link } from "../ui/Link";
import { panel } from "../ui/panel";
import { RelativeTime } from "../ui/RelativeTime";
import { PathBar } from "./PathBar";
import { blobUrl, commitUrl, shortSha } from "./urls";

export function BlamePage({ page }: { page: PageOf<"blame"> }) {
  const { repo } = page;
  const { path, chunks } = page.data;
  return (
    <div>
      <PathBar
        repo={repo}
        path={path}
        actions={
          <Link
            href={blobUrl(repo, repo.ref, path)}
            className="flex h-7 items-center rounded-chip px-2.5 text-caption text-fg-muted transition-colors hover:bg-raised hover:text-fg"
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
                <tr key={c.startLine + i} id={`L${c.startLine + i}`} className={`target:bg-accent/15 ${i === 0 ? "border-t border-line first:border-t-0" : ""}`}>
                  <td className="w-64 max-w-64 border-r border-line bg-raised/30 px-3 align-top font-sans">
                    {i === 0 && (
                      <div className="flex items-center gap-2 py-0.5">
                        <Link href={commitUrl(repo, c.sha)} className="min-w-0 flex-1 truncate text-fg-muted hover:text-fg" title={c.subject}>
                          {c.subject}
                        </Link>
                        <span className="shrink-0 text-fg-subtle">
                          <RelativeTime unix={c.authorDate} />
                        </span>
                      </div>
                    )}
                    {i === 1 && (
                      <div className="truncate text-fg-subtle">
                        {c.author} · <span className="font-mono">{shortSha(c.sha)}</span>
                      </div>
                    )}
                  </td>
                  <td className="w-px px-3 text-right align-top text-fg-subtle select-none">{c.startLine + i}</td>
                  <td className="code pr-4 whitespace-pre text-fg" dangerouslySetInnerHTML={{ __html: html || " " }} />
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
