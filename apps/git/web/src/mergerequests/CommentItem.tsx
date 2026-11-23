import type { MRComment } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { Markdown } from "../ui/Markdown";
import { RelativeTime } from "../ui/RelativeTime";

type Props = { comment: MRComment; canDelete: boolean; onDelete: () => void; location?: string; onLocation?: () => void };

export function CommentItem({ comment, canDelete, onDelete, location, onLocation }: Props) {
  return (
    <div className="overflow-hidden rounded-control border border-line bg-surface shadow-highlight">
      <div className="flex items-center gap-2 border-b border-line bg-raised/40 px-3 py-1.5 text-xs text-fg-muted">
        <Avatar name={comment.author || "?"} size="sm" />
        <span className="font-medium text-fg">{comment.author || "A deleted user"}</span>
        {location && (
          <button onClick={onLocation} className="min-w-0 cursor-pointer truncate rounded-chip font-mono text-accent hover:underline">
            {location}
          </button>
        )}
        <span className="ml-auto shrink-0 text-fg-subtle">
          <RelativeTime unix={comment.createdAt} />
        </span>
        {canDelete && (
          <button onClick={onDelete} className="shrink-0 cursor-pointer rounded-chip px-1 text-fg-subtle transition-colors hover:text-danger">
            Delete
          </button>
        )}
      </div>
      <Markdown html={comment.html} className="px-4 py-3" />
    </div>
  );
}
