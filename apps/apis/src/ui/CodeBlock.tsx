import type { ReactNode } from "react";
import { CopyButton } from "~/ui/CopyButton";

export function CodeBlock({
  title,
  value,
  children,
}: {
  title: ReactNode;
  value: string;
  children?: ReactNode;
}) {
  return (
    <figure className="bg-raised rounded-panel min-w-0 overflow-hidden">
      <figcaption className="text-fg-muted text-caption flex min-h-11 items-center justify-between gap-3 pr-2 pl-4 font-medium">
        {title}
        <CopyButton value={value} label="this code" />
      </figcaption>
      <pre className="bg-raised max-h-160 overflow-auto px-4 pt-1 pb-4 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap">
        {children ?? value}
      </pre>
    </figure>
  );
}
