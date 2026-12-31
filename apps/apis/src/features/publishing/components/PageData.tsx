import type { PublicApi } from "~/features/publishing/public-doc";
import { ChevronRight } from "lucide-react";
import { CodeBlock } from "~/ui/CodeBlock";
import { JsonText } from "~/ui/JsonText";

export function PageData({ data }: { data: PublicApi }) {
  const text = JSON.stringify(data, null, 2);
  return (
    <details className="group flex flex-col gap-3">
      <summary className="text-fg-muted hover:text-fg flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-sm font-medium transition-colors duration-150">
        <ChevronRight className="size-4 transition-transform duration-150 group-open:rotate-90" />
        Everything that goes out, as data
      </summary>
      <CodeBlock title="This is all the page gets" value={text}>
        <JsonText text={text} />
      </CodeBlock>
    </details>
  );
}
