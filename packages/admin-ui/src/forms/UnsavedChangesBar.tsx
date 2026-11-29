import type { ReactNode } from "react";
import { Button } from "../buttons/Button";
import { useUnsavedChangesGuard } from "./use-unsaved-changes-guard";

interface UnsavedChangesBarProps {
  // The bar shows only while this is true.
  dirty: boolean;
  // What changed, e.g. "Email and shipping address changed".
  summary?: ReactNode;
  onSave: () => void;
  onDiscard: () => void;
  saving?: boolean;
  saveLabel?: string;
  discardLabel?: string;
  title?: string;
}

export function UnsavedChangesBar({
  dirty,
  summary,
  onSave,
  onDiscard,
  saving,
  saveLabel = "Save changes",
  discardLabel = "Discard",
  title = "Unsaved changes",
}: UnsavedChangesBarProps) {
  useUnsavedChangesGuard(dirty);
  if (!dirty) return null;

  return (
    <div className="sticky bottom-4 z-20">
      <div
        role="status"
        className="border-line bg-surface rounded-card shadow-bar flex flex-wrap items-center gap-x-3 gap-y-2 border py-2.5 pr-2.5 pl-4"
      >
        <span className="bg-warning size-2 shrink-0 rounded-full" />
        <span className="text-sm font-medium">{title}</span>
        {summary ? (
          <span className="text-fg-muted min-w-0 flex-1 truncate text-sm max-sm:basis-full max-sm:order-last">
            {summary}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={onDiscard} disabled={saving}>
            {discardLabel}
          </Button>
          <Button variant="primary" onClick={onSave} loading={saving}>
            {saveLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
