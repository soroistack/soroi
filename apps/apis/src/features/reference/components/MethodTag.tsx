import { cn } from "@soroi/ui";

const COLORS: Record<string, string> = {
  GET: "text-fg-muted",
  POST: "text-add",
  PUT: "text-accent",
  PATCH: "text-accent",
  DELETE: "text-danger",
};

const SHORT: Record<string, string> = { DELETE: "DEL", OPTIONS: "OPT" };

export function MethodTag({
  method,
  short = false,
  className,
}: {
  method: string;
  short?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "shrink-0 font-mono font-semibold",
        COLORS[method] ?? "text-fg-muted",
        className,
      )}
    >
      {(short && SHORT[method]) || method}
    </span>
  );
}
