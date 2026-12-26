import { useState } from "react";
import { cn } from "@soroi/ui";
import { toast } from "sonner";
import { FileIcon } from "~/features/browser/components/FileIcon";
import {
  DEMO_TOKEN,
  linkUrl,
  newPlan,
  plan,
} from "~/features/landing/demo-files";
import { formatBytes } from "~/features/nodes/file-types";

const versions = [
  { file: plan, label: "plan 12 December.png" },
  { file: newPlan, label: "plan, sink by the window.png" },
];

// Mari uploads a new version. The name and the link above it do not change.
export function VersionDemo() {
  const [current, setCurrent] = useState(plan);
  const [changed, setChanged] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="bg-surface rounded-panel flex flex-col gap-3 p-4">
        <p className="text-fg-muted truncate font-mono text-sm">
          {linkUrl(DEMO_TOKEN)}
        </p>
        <div className="rounded-control grid overflow-hidden">
          {versions.map(({ file }) => (
            <img
              key={file.src}
              src={file.src}
              alt={
                file === current
                  ? file === plan
                    ? "A floor plan with the sink at the wall"
                    : "A floor plan with the sink by the window"
                  : ""
              }
              width={1200}
              height={800}
              loading="lazy"
              className={cn(
                "col-start-1 row-start-1 h-auto w-full transition-opacity duration-300",
                file !== current && "opacity-0",
              )}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <p className="font-display font-medium tracking-tight">{plan.name}</p>
          <p aria-live="polite" className="text-fg-muted text-sm">
            {formatBytes(current.size)}, changed{" "}
            {changed ? "just now" : "3 d ago"}
          </p>
        </div>
      </div>
      <fieldset>
        <legend className="pb-2 text-sm font-medium">
          Upload a new version from your computer
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {versions.map(({ file, label }) => (
            <button
              key={label}
              type="button"
              disabled={file === current}
              onClick={() => {
                setCurrent(file);
                setChanged(true);
                toast.success("Saved the new version.");
              }}
              className="bg-surface rounded-control hover:not-disabled:bg-raised flex h-11 min-w-0 cursor-pointer items-center gap-3 px-3 text-sm transition-[background-color,opacity] duration-150 disabled:cursor-default disabled:opacity-50"
            >
              <FileIcon kind="file" mime={file.mime} />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
