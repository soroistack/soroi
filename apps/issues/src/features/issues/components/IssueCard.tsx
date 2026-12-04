import type { DragEvent } from "react";
import type { Card, Lookups } from "~/features/issues/use-board-data";
import { useQueryClient } from "@tanstack/react-query";
import { displayName } from "~/features/accounts/accounts";
import { LabelChip } from "~/features/issues/components/LabelChip";
import { PriorityIcon } from "~/features/issues/components/PriorityIcon";
import { priorityName } from "~/features/issues/issues";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";

export function IssueCard({
  card,
  lookup,
  href,
  dragging,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  card: Card;
  lookup: Lookups;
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
  // Loads the issue on hover or focus, so the panel usually has it before the click.
  const preload = () =>
    void queryClient.prefetchQuery(
      trpc.issues.get.queryOptions({ ref: card.identifier }),
    );
  return (
    <a
      href={href}
      data-card-id={card.id}
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onPointerEnter={preload}
      onFocus={preload}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onOpen();
      }}
      className={`group rounded-control border-line bg-surface shadow-card hover:border-line-strong focus-visible:border-accent-fg focus-visible:ring-accent-fg flex cursor-grab flex-col gap-2.5 border p-3 transition-[border-color,opacity,scale] duration-150 focus-visible:ring-1 focus-visible:outline-none active:cursor-grabbing ${dragging ? "scale-98 opacity-40" : ""}`}
    >
      <div className="flex items-start gap-2">
        <p className="text-fg min-w-0 flex-1 text-sm leading-5 font-medium">
          {card.title}
        </p>
        <Avatar user={assignee} />
      </div>
      <div className="text-fg-subtle flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-xs">{card.identifier}</span>
        {card.priority > 0 && (
          <span title={priorityName(card.priority)} className="inline-flex">
            <PriorityIcon priority={card.priority} />
            <span className="sr-only">{priorityName(card.priority)}</span>
          </span>
        )}
        {labels.map((l) => (
          <LabelChip key={l.id} name={l.name} tone={l.tone} />
        ))}
        {card.commentCount > 0 && (
          <span className="ml-auto inline-flex items-center gap-1 font-mono text-xs">
            <Icon name="comment" className="size-3.5" />
            {card.commentCount}
          </span>
        )}
      </div>
      {assignee && (
        <span className="sr-only">Assigned to {displayName(assignee)}</span>
      )}
    </a>
  );
}
