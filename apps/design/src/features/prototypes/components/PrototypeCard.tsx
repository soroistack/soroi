import type { Access } from "~/features/prototypes/prototypes";
import { Link } from "@tanstack/react-router";
import { ScaledFrame } from "~/features/frames/components/ScaledFrame";
import { frameKey, frameUrl } from "~/features/frames/frames";
import { formatTime } from "~/ui/format-time";

export function PrototypeCard({
  prototype,
}: {
  prototype: {
    id: string;
    title: string;
    access: Access;
    updatedAt: Date;
    componentsVersion: number;
    screens: { id: string; version: number; width: number }[];
  };
}) {
  const first = prototype.screens[0];
  const count = prototype.screens.length;
  return (
    <Link
      to="/p/$prototypeId"
      params={{ prototypeId: prototype.id }}
      className="group bg-surface hover:bg-raised rounded-panel flex flex-col gap-3 p-2.5 transition-colors"
    >
      <div className="rounded-control relative aspect-video overflow-hidden">
        {first ? (
          <ScaledFrame
            src={frameUrl(first.id, frameKey(first, prototype))}
            title={prototype.title}
            width={first.width}
            className="size-full"
          />
        ) : (
          <div className="bg-raised text-fg-subtle text-caption grid size-full place-items-center">
            No screens yet
          </div>
        )}
        {count > 1 ? (
          <span className="bg-fg/80 text-canvas text-2xs absolute right-2 bottom-2 rounded-md px-1.5 py-0.5 font-mono">
            {count} screens
          </span>
        ) : null}
      </div>
      <div className="flex items-baseline justify-between gap-3 px-1 pb-1">
        <h3 className="truncate font-medium">{prototype.title}</h3>
        <span className="text-fg-subtle text-2xs shrink-0">
          {prototype.access === "owner"
            ? formatTime(prototype.updatedAt)
            : prototype.access === "edit"
              ? "Shared, can edit"
              : "Shared, view only"}
        </span>
      </div>
    </Link>
  );
}
