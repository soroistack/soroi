import type { AdDraft } from "~/features/changes/change";
import type { Platform } from "~/features/platforms/platform";
import { cn } from "@soroi/ui";

// A plain look at how the ad reads: a search ad for Google, a feed post for Meta.
// The parent gives it its background.
export function AdPreview({
  ad,
  platform,
  className,
}: {
  ad: AdDraft;
  platform: Platform;
  className?: string;
}) {
  const host = (() => {
    try {
      return new URL(ad.link).host;
    } catch {
      return ad.link;
    }
  })();
  if (platform === "google") {
    return (
      <div className={cn("flex flex-col gap-1 p-4", className)}>
        <p className="text-fg-subtle text-caption">
          <span className="text-fg font-medium">Sponsored</span> · {host}
        </p>
        <p className="text-google text-lg leading-snug font-medium">
          {ad.headline}
        </p>
        <p className="text-fg-muted text-sm">
          {ad.body}{" "}
          {ad.cta ? (
            <span className="text-fg font-medium">
              {/[.!?]$/.test(ad.cta) ? ad.cta : `${ad.cta}.`}
            </span>
          ) : null}
        </p>
      </div>
    );
  }
  return (
    <div className={cn("flex flex-col overflow-hidden", className)}>
      <p className="text-fg-muted p-4 pb-3 text-sm">{ad.body}</p>
      <div className="bg-meta/15 text-fg font-display grid aspect-video place-items-center px-6 text-center text-lg font-medium">
        {ad.headline}
      </div>
      <div className="flex items-center justify-between gap-3 p-4 pt-3">
        <span className="text-fg-subtle text-caption truncate">{host}</span>
        <span className="bg-raised rounded-chip text-caption px-3 py-1.5 font-medium">
          {ad.cta}
        </span>
      </div>
    </div>
  );
}
