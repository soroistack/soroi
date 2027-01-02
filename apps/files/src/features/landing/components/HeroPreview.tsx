import { buttonVariants } from "@soroi/ui";
import { Download } from "lucide-react";
import { plan } from "~/features/landing/demo-files";
import { formatBytes } from "~/features/nodes/file-types";
import { FilePreview } from "~/features/preview/components/FilePreview";

export function HeroPreview() {
  return (
    <div className="rounded-panel bg-surface shadow-menu flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-display text-title truncate font-medium tracking-tight">
            {plan.name}
          </p>
          <p className="text-fg-muted text-sm">
            {formatBytes(plan.size)} · changed just now
          </p>
        </div>
        <span className={buttonVariants({ variant: "primary" })}>
          <Download />
          Download
        </span>
      </div>
      <div className="flex flex-col">
        <FilePreview
          src={plan.src!}
          name={plan.name}
          mime={plan.mime}
          size={plan.size}
        />
      </div>
    </div>
  );
}
