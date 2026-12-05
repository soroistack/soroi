import type { LngLat } from "@soroi/map-nav";
import { Briefcase, House } from "lucide-react";
import { cn } from "@soroi/ui";
import { SAVED_LABELS } from "~/features/saved/saved";
import { useSaved } from "~/features/saved/use-saved";
import { accountLoginUrl } from "~/platform/account-links";

const ICONS = { home: House, work: Briefcase };

/** "Home" and "Work" toggles for one place on the place card. */
export function SaveButtons({
  placeRef,
  name,
  position,
}: {
  placeRef: string;
  name: string;
  position: LngLat;
}) {
  const saved = useSaved();
  if (saved.loading) return null;
  if (saved.places === null)
    return (
      <a
        href={accountLoginUrl("/")}
        className="text-fg-muted hover:text-fg text-xs"
      >
        Sign in to save this place as home or work.
      </a>
    );
  return (
    <div className="flex gap-2">
      {(["home", "work"] as const).map((kind) => {
        const Icon = ICONS[kind];
        const isThis = saved.of(kind)?.ref === placeRef;
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={isThis}
            onClick={() =>
              isThis
                ? saved.forget(kind)
                : saved.save({ kind, ref: placeRef, name, position })
            }
            className={cn(
              "text-fg flex h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm",
              isThis ? "bg-accent/15" : "bg-raised hover:bg-raised/70",
            )}
          >
            <Icon className="size-4" />
            {isThis
              ? `Saved as ${SAVED_LABELS[kind].toLowerCase()}`
              : `Set as ${SAVED_LABELS[kind].toLowerCase()}`}
          </button>
        );
      })}
    </div>
  );
}
