import type { Readme } from "../app/types";

export function ReadmeView({ readme }: { readme: Readme }) {
  return (
    <div className="mt-5 overflow-hidden rounded-lg border border-line bg-panel">
      <div className="border-b border-line px-4 py-2.5 font-mono text-xs font-medium text-muted">{readme.path}</div>
      {readme.html !== undefined ? (
        <div className="markdown px-6 py-5 text-sm" dangerouslySetInnerHTML={{ __html: readme.html }} />
      ) : (
        <pre className="overflow-x-auto px-6 py-5 font-mono text-xs leading-5 whitespace-pre-wrap">{readme.text}</pre>
      )}
    </div>
  );
}
