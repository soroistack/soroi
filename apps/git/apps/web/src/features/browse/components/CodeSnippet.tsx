import { CopyButton } from "~/ui/CopyButton";
import { panel } from "~/ui/panel";

export function CodeSnippet({ title, code }: { title: string; code: string }) {
  return (
    <div className={`${panel} overflow-hidden`}>
      <div className="border-line flex items-center justify-between border-b py-1 pr-1.5 pl-4">
        <span className="text-sm font-medium">{title}</span>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto px-4 py-3.5 font-mono text-xs leading-5">
        {code}
      </pre>
    </div>
  );
}
