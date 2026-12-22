import { Button, cn, inputClasses } from "@soroi/ui";
import { Check, Copy, UserPlus, X } from "lucide-react";

export function FilmShareDialog({ shared }: { shared: boolean }) {
  return (
    <div className="bg-scrim absolute inset-0 flex items-start justify-center py-16">
      <div className="rounded-panel border-line-strong bg-surface shadow-menu animate-pop-in flex w-full max-w-lg flex-col gap-5 border p-6">
        <span className="font-display flex items-center justify-between text-lg font-medium tracking-tight">
          Share this page
          <X className="text-fg-subtle size-4" />
        </span>
        <span className="flex flex-col gap-3">
          <span className="text-sm font-medium">People</span>
          <span className="flex gap-2">
            <span
              className={cn(
                inputClasses,
                "text-fg-subtle flex h-10 items-center",
              )}
            >
              name@example.com
            </span>
            <Button>
              <UserPlus />
              Share
            </Button>
          </span>
        </span>
        <span className="bg-raised/60 rounded-control flex flex-col gap-3 p-4">
          <span className="flex items-start gap-3">
            <span
              className={cn(
                "mt-1 grid size-4 shrink-0 place-items-center rounded-sm transition-colors duration-150",
                shared
                  ? "bg-accent text-accent-ink"
                  : "bg-fg-subtle/40 text-transparent",
              )}
            >
              <Check className="size-3" strokeWidth={3} />
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Secret link</span>
              <span className="text-fg-muted text-caption">
                Only people who know this exact link can read the page and its
                images. No list or search shows it.
              </span>
            </span>
          </span>
          {shared ? (
            <span className="animate-pop-in flex gap-2">
              <span
                className={cn(
                  inputClasses,
                  "flex h-10 items-center truncate font-mono",
                )}
              >
                https://notes.soroi.dev/s/vosu-weekend
              </span>
              <Button>
                <Copy />
                Copy
              </Button>
            </span>
          ) : null}
        </span>
      </div>
    </div>
  );
}
