import type { KeyCommentRow } from "~/features/translations/translation-types";
import { X } from "lucide-react";
import { SOURCE_LABELS } from "~/features/translations/translations";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { formatTime } from "~/ui/format-time";

export function CommentItem({
  comment,
  onDelete,
}: {
  comment: KeyCommentRow;
  onDelete: () => void;
}) {
  return (
    <li className="group flex flex-col gap-1">
      <div className="text-caption text-fg-subtle flex items-center gap-2">
        <span className="text-fg-muted">
          {comment.authorName ?? "Deleted user"}
        </span>
        {comment.source === "web" ? null : (
          <Badge
            tone="accent"
            title={
              comment.tokenName
                ? `${comment.source === "mcp" ? "Agent" : "Token"}: ${comment.tokenName}`
                : undefined
            }
          >
            {SOURCE_LABELS[comment.source]}
          </Badge>
        )}
        <time dateTime={comment.createdAt.toISOString()}>
          {formatTime(comment.createdAt)}
        </time>
        {comment.mine ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete comment"
            className="ml-auto size-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            onClick={onDelete}
          >
            <X />
          </Button>
        ) : null}
      </div>
      <p className="text-sm whitespace-pre-wrap">{comment.body}</p>
    </li>
  );
}
