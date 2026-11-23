import type { PageOf } from "../app/types";
import { Link } from "../ui/Link";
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
          <Link href={blobUrl(repo, repo.ref, path)} className="flex h-7 items-center rounded-md px-2 text-xs text-muted hover:bg-hover hover:text-fg">
            Normal view
          </Link>
        }
      />
      <div className="overflow-x-auto rounded-lg border border-line bg-panel font-mono text-xs leading-5">
        <table className="w-full border-collapse">
          <tbody>
            {chunks.map((c) =>
              c.lines.map((html, i) => (
                <tr key={c.startLine + i} id={`L${c.startLine + i}`} className={`code-line ${i === 0 ? "border-t border-line" : ""}`}>
                  <td className="w-64 max-w-64 border-r border-line px-3 align-top font-sans">
                    {i === 0 && (
                      <div className="flex items-center gap-2 py-0.5">
                        <Link href={commitUrl(repo, c.sha)} className="min-w-0 flex-1 truncate text-muted hover:text-fg" title={c.subject}>
                          {c.subject}
                        </Link>
                        <span className="shrink-0 text-faint">
                          <RelativeTime unix={c.authorDate} />
                        </span>
                      </div>
                    )}
                    {i === 1 && (
                      <div className="truncate text-faint">
                        {c.author} · {shortSha(c.sha)}
                      </div>
                    )}
                  </td>
                  <td className="w-px select-none px-3 text-right align-top text-faint">{c.startLine + i}</td>
                  <td className="code pr-4 whitespace-pre" dangerouslySetInnerHTML={{ __html: html || " " }} />
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
