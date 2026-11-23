import type { Readme } from "../app/types";
import { Icon } from "../ui/Icon";
import { Markdown } from "../ui/Markdown";
import { panel } from "../ui/panel";

export function ReadmeView({ readme }: { readme: Readme }) {
  return (
    <div className={`${panel} mt-6 overflow-hidden`}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 font-mono text-xs text-fg-muted sm:px-5">
        <Icon name="book" className="size-3.5 text-fg-subtle" />
        {readme.path}
      </div>
      {readme.html !== undefined ? (
        <Markdown html={readme.html} className="px-5 py-6 sm:px-8" />
      ) : (
        <pre className="overflow-x-auto px-5 py-6 font-mono text-xs leading-5 whitespace-pre-wrap sm:px-8">{readme.text}</pre>
      )}
    </div>
  );
}
