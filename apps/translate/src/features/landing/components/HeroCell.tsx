import type { ReactNode } from "react";
import { cn } from "@soroi/ui";
import { Badge } from "~/ui/Badge";

export function HeroCell({
  code,
  text,
  editing = false,
  pending = false,
  writer,
  source,
  children,
}: {
  code: string;
  text: string;
  editing?: boolean;
  pending?: boolean;
  writer: string | null;
  source: "Web" | "MCP";
  children?: ReactNode;
}) {
  return (
    <div className="relative min-w-0 px-2 sm:px-3">
      <div
        data-link={code === "et" ? "pull" : undefined}
        data-exit="down"
        className="flex w-fit max-w-full flex-col items-start gap-1"
      >
        <p
          lang={code}
          className={cn(
            "text-sm leading-7 font-medium whitespace-nowrap sm:text-lg",
            pending && "text-accent",
          )}
        >
          {text || editing ? (
            <span className={source === "MCP" ? "tr-arrive" : undefined}>
              {text}
            </span>
          ) : (
            <span className="text-danger/80 text-caption">Missing</span>
          )}
          {editing ? <span className="trail-caret" /> : null}
        </p>
        <p
          className={cn(
            "text-caption text-fg-muted flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 transition-opacity duration-200",
            !writer && "opacity-0",
          )}
        >
          {writer ?? "Nobody"}
          <Badge tone={source === "Web" ? "neutral" : "accent"}>{source}</Badge>
        </p>
      </div>
      {children}
    </div>
  );
}
