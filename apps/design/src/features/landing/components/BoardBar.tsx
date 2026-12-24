import type { RemoteCursor } from "~/features/live/use-live-board";
import { PresenceAvatars } from "~/features/board/components/PresenceAvatars";
import { BOARD_TITLE } from "~/features/landing/demo-board";

export function BoardBar({
  details,
  cursors,
}: {
  details: string;
  cursors: RemoteCursor[];
}) {
  return (
    <div className="bg-surface flex h-12 items-center gap-3 px-4">
      <div className="mr-auto flex min-w-0 flex-col">
        <p className="truncate text-sm font-semibold">{BOARD_TITLE}</p>
        <p className="text-fg-subtle text-2xs truncate">{details}</p>
      </div>
      <PresenceAvatars cursors={cursors} />
    </div>
  );
}
