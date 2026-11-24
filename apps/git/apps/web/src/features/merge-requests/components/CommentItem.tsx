import type { ReviewComment } from "~/features/browse/review";
import { Avatar } from "~/ui/Avatar";
import { Markdown } from "~/ui/Markdown";
import { RelativeTime } from "~/ui/RelativeTime";

interface Props {
  comment: ReviewComment;
  canDelete: boolean;
  onDelete: () => void;
  location?: string;
  onLocation?: () => void;
}

export function CommentItem({
  comment,
  canDelete,
  onDelete,
  location,
  onLocation,
}: Props) {
  return (
    <div className="rounded-control border-line bg-surface shadow-highlight overflow-hidden border">
      <div className="border-line bg-raised/40 text-fg-muted flex items-center gap-2 border-b px-3 py-1.5 text-xs">
        <Avatar name={comment.author || "?"} size="sm" />
        <span className="text-fg font-medium">
          {comment.author || "A deleted user"}
        </span>
        {location && (
          <button
            type="button"
            onClick={onLocation}
            className="rounded-chip text-accent min-w-0 cursor-pointer truncate font-mono hover:underline"
          >
            {location}
          </button>
        )}
        <span className="text-fg-subtle ml-auto shrink-0">
          <RelativeTime unix={comment.createdAt} />
        </span>
        {canDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="rounded-chip text-fg-subtle hover:text-danger shrink-0 cursor-pointer px-1 transition-colors"
          >
            Delete
          </button>
        )}
      </div>
      <Markdown html={comment.html} className="px-4 py-3" />
    </div>
  );
}
