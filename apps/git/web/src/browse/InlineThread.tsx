import type { MRComment } from "../app/types";
import { CommentForm } from "../mergerequests/CommentForm";
import { CommentItem } from "../mergerequests/CommentItem";
import type { LineReview } from "./review";

type Props = { comments: MRComment[]; review: LineReview; formOpen: boolean; onAdd: (body: string) => Promise<void>; onClose: () => void };

// The thread sticks to the left edge and is one pane wide, so it stays in view while long lines scroll sideways.
export function InlineThread({ comments, review, formOpen, onAdd, onClose }: Props) {
  return (
    <div className="sticky left-0 max-w-pane px-3 py-3 font-sans whitespace-normal sm:px-4">
      <div className="max-w-3xl space-y-2">
        {comments.map((c) => (
          <CommentItem
            key={c.id}
            comment={c}
            canDelete={review.canModerate || c.author === review.viewer}
            onDelete={() => review.onDelete(c.id)}
          />
        ))}
        {formOpen && <CommentForm onSubmit={onAdd} onCancel={onClose} placeholder="Comment on this line" autoFocus />}
      </div>
    </div>
  );
}
