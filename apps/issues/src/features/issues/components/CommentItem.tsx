import type { IssueDetail, Lookups } from "~/features/issues/use-board-data";
import { useState } from "react";
import { ConfirmDialog } from "@soroi/ui";
import { displayName } from "~/features/accounts/accounts";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";
import { Markdown } from "~/ui/Markdown";
import { useNow } from "~/ui/now-context";
import { relativeTime } from "~/ui/relative-time";

export function CommentItem({
  comment,
  lookup,
  canDelete,
  onDelete,
}: {
  comment: IssueDetail["comments"][number];
  lookup: Lookups;
  canDelete: boolean;
  onDelete: () => void;
}) {
  const now = useNow();
  const author = lookup.member.get(comment.authorId) ?? null;
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="group flex gap-3">
      <Avatar user={author} size="md" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex items-center gap-2 text-xs">
          <span className="text-fg font-medium">
            {author ? displayName(author) : "Former member"}
          </span>
          <span className="text-fg-subtle">
            {relativeTime(comment.createdAt.getTime() / 1000, now)}
            {comment.edited && " · edited"}
          </span>
          {canDelete && (
            <button
              type="button"
              aria-label="Delete comment"
              onClick={() => setConfirming(true)}
              className="rounded-chip text-fg-subtle hover:text-danger ml-auto grid size-6 cursor-pointer place-items-center opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            >
              <Icon name="trash" className="size-3.5" />
            </button>
          )}
        </p>
        <Markdown text={comment.body} />
      </div>
      {confirming && (
        <ConfirmDialog
          title="Delete this comment?"
          confirmLabel="Delete comment"
          onConfirm={onDelete}
          onClose={() => setConfirming(false)}
        />
      )}
    </li>
  );
}
