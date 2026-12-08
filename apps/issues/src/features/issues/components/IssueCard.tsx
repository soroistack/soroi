import type { Card, Lookups } from "~/features/issues/use-board-data";
import { memo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { displayName } from "~/features/accounts/accounts";
import { AssigneePicker } from "~/features/issues/components/AssigneePicker";
import { LabelChip } from "~/features/issues/components/LabelChip";
import { LabelsPicker } from "~/features/issues/components/LabelsPicker";
import { PriorityIcon } from "~/features/issues/components/PriorityIcon";
import { PriorityPicker } from "~/features/issues/components/PriorityPicker";
import { priorityName } from "~/features/issues/issues";
import { useIssueMutations } from "~/features/issues/use-issue-mutations";
import { usePreloadIssuePage } from "~/features/issues/use-preload-issue-page";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";

// Empty fields stay hidden until the card is hovered or focused, so cards stay calm.
// The title link stretches over the whole card; the pickers sit above it (z-10).
const whenEmpty =
  "opacity-0 transition-opacity group-hover:opacity-100 group-has-[a:focus-visible]:opacity-100 focus-within:opacity-100 has-data-popup-open:opacity-100";

// Memoized: while a card is dragged, every card's sortable state changes on each
// move. Without this, every picker on the board renders again on each move.
export const IssueCard = memo(function IssueCard({
  card,
  lookup,
  viewerId,
  href,
  lifted = false,
  onOpen,
}: {
  card: Card;
  lookup: Lookups;
  viewerId: string;
  href: string;
  lifted?: boolean;
  onOpen?: (identifier: string) => void;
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
  // Loads the issue on hover, touch or focus, so the page usually has it before the click.
  const preloadPage = usePreloadIssuePage();
  const preload = () => {
    preloadPage();
    void queryClient.prefetchQuery(
      trpc.issues.get.queryOptions({ ref: card.identifier }),
    );
  };
  return (
    <div
      data-card-id={lifted ? undefined : card.id}
      onPointerEnter={(e) => {
        if (e.buttons === 0) preload();
      }}
      onPointerDown={preload}
      className={`group rounded-control has-[a:focus-visible]:bg-selected relative flex flex-col gap-1.5 px-3.5 py-3 transition-colors duration-150 ${lifted ? "bg-raised shadow-lift cursor-grabbing" : "bg-surface hover:bg-raised cursor-grab"}`}
    >
      <div className="text-fg-subtle flex h-5 items-center gap-2">
        <span className="font-mono text-xs">{card.identifier}</span>
        <span className="-m-1 ml-auto">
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
      <a
        href={href}
        draggable={false}
        onFocus={preload}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          onOpen?.(card.identifier);
        }}
        className="text-fg after:rounded-control -mt-0.5 cursor-[inherit] text-sm leading-5 font-medium outline-none after:absolute after:inset-0"
      >
        {card.title}
      </a>
      <div className="text-fg-subtle -ml-1 flex flex-wrap items-center gap-1">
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
});
