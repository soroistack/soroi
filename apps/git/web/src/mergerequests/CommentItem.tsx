import type { MRComment } from "../app/types";
import { Avatar } from "../ui/Avatar";
import { RelativeTime } from "../ui/RelativeTime";

type Props = { comment: MRComment; canDelete: boolean; onDelete: () => void; location?: string; onLocation?: () => void };

export function CommentItem({ comment, canDelete, onDelete, location, onLocation }: Props) {
  return (
    <div className="rounded-lg border border-line bg-panel">
      <div className="flex items-center gap-2 border-b border-line px-3 py-1.5 text-xs text-muted">
        <Avatar name={comment.author || "?"} size="sm" />
        <span className="font-medium text-fg">{comment.author || "A deleted user"}</span>
        {location && (
          <button onClick={onLocation} className="min-w-0 truncate font-mono text-accent hover:underline">
            {location}
          </button>
        )}
        <span className="ml-auto shrink-0">
          <RelativeTime unix={comment.createdAt} />
        </span>
        {canDelete && (
          <button onClick={onDelete} className="shrink-0 text-faint hover:text-del">
            Delete
          </button>
        )}
      </div>
      <div className="markdown px-3 py-2 text-sm" dangerouslySetInnerHTML={{ __html: comment.html }} />
    </div>
  );
}
