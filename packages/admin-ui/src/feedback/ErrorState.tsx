import type { ReactNode } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";
import { Button } from "../buttons/Button";
import { cn } from "../theme/class-names";

interface ErrorStateProps {
  title?: ReactNode;
  description?: ReactNode;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = "Could not load this",
  description = "Check your connection and try again.",
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center gap-3 px-6 py-14 text-center",
        className,
      )}
    >
      <span className="bg-danger-soft text-danger rounded-card flex size-11 items-center justify-center">
        <TriangleAlert className="size-5" />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="font-semibold">{title}</p>
        <p className="text-fg-muted text-sm">{description}</p>
      </div>
      {onRetry ? (
        <Button icon={RotateCw} onClick={onRetry} className="mt-1">
          Try again
        </Button>
      ) : null}
    </div>
  );
}
