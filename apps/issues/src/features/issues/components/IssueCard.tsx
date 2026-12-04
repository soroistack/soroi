import type { DragEvent } from "react";
import type { Card, Lookups } from "~/features/issues/use-board-data";
import { useQueryClient } from "@tanstack/react-query";
import { displayName } from "~/features/accounts/accounts";
import { AssigneePicker } from "~/features/issues/components/AssigneePicker";
import { LabelChip } from "~/features/issues/components/LabelChip";
import { LabelsPicker } from "~/features/issues/components/LabelsPicker";
import { PriorityIcon } from "~/features/issues/components/PriorityIcon";
import { PriorityPicker } from "~/features/issues/components/PriorityPicker";
import { priorityName } from "~/features/issues/issues";
import { useIssueMutations } from "~/features/issues/use-issue-mutations";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";

// Empty fields stay hidden until the card is hovered or focused, so cards stay calm.
// The title link stretches over the whole card; the pickers sit above it (z-10).
const whenEmpty =
  "opacity-0 transition-opacity group-hover:opacity-100 group-has-[a:focus-visible]:opacity-100 focus-within:opacity-100 has-data-popup-open:opacity-100";

export function IssueCard({
  card,
  lookup,
  viewerId,
  href,
  dragging,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  card: Card;
  lookup: Lookups;
  viewerId: string;
  href: string;
  dragging: boolean;
  onOpen: () => void;
  onDragStart: (e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}) {
  const assignee = card.assigneeId
    ? (lookup.member.get(card.assigneeId) ?? null)
    : null;
  const labels = card.labelIds.flatMap((id) => lookup.label.get(id) ?? []);
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { update } = useIssueMutations();
  const save = (fields: Omit<Parameters<typeof update.mutate>[0], "id">) =>
    update.mutate({ id: card.id, ...fields });
  // Loads the issue on hover or focus, so the page usually has it before the click.
  const preload = () =>
    void queryClient.prefetchQuery(
      trpc.issues.get.queryOptions({ ref: card.identifier }),
    );
  return (
    <div
      data-card-id={card.id}
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onPointerEnter={preload}
      className={`group rounded-control bg-surface hover:bg-raised has-[a:focus-visible]:bg-selected relative flex cursor-grab flex-col gap-2.5 p-3 transition-[background-color,opacity,scale] duration-150 active:cursor-grabbing ${dragging ? "scale-98 opacity-40" : ""}`}
    >
      <div className="flex items-start gap-2">
        <a
          href={href}
          draggable={false}
          onFocus={preload}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            onOpen();
          }}
          className="text-fg after:rounded-control min-w-0 flex-1 cursor-grab text-sm leading-5 font-medium outline-none after:absolute after:inset-0 active:cursor-grabbing"
        >
          {card.title}
        </a>
        <span className="-m-1">
          <AssigneePicker
            look="inline"
            members={[...lookup.member.values()]}
            value={card.assigneeId}
            viewerId={viewerId}
            onChange={(assigneeId) => save({ assigneeId })}
          >
            <Avatar user={assignee} />
            {assignee && (
              <span className="sr-only">
                Assigned to {displayName(assignee)}
              </span>
            )}
          </AssigneePicker>
        </span>
      </div>
      <div className="text-fg-subtle -ml-1 flex flex-wrap items-center gap-1">
        <span className="pl-1 font-mono text-xs">{card.identifier}</span>
        <span className={card.priority > 0 ? "" : whenEmpty}>
          <PriorityPicker
            look="inline"
            value={card.priority}
            onChange={(priority) => save({ priority })}
          >
            <PriorityIcon priority={card.priority} />
            <span className="sr-only">{priorityName(card.priority)}</span>
          </PriorityPicker>
        </span>
        <span className={labels.length > 0 ? "" : whenEmpty}>
          <LabelsPicker
            look="inline"
            labels={[...lookup.label.values()]}
            value={card.labelIds}
            onChange={(labelIds) => save({ labelIds })}
          >
            {labels.length > 0 ? (
              labels.map((l) => (
                <LabelChip key={l.id} name={l.name} tone={l.tone} />
              ))
            ) : (
              <Icon name="tag" className="size-3.5" />
            )}
          </LabelsPicker>
        </span>
        {card.commentCount > 0 && (
          <span className="ml-auto inline-flex items-center gap-1 font-mono text-xs">
            <Icon name="comment" className="size-3.5" />
            {card.commentCount}
          </span>
        )}
      </div>
    </div>
  );
}
