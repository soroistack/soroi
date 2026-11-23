import type { MRComment } from "../app/types";
import { CommentForm } from "../mergerequests/CommentForm";
import { CommentItem } from "../mergerequests/CommentItem";
import type { LineReview } from "./review";

type Props = { comments: MRComment[]; review: LineReview; formOpen: boolean; onAdd: (body: string) => Promise<void>; onClose: () => void };

export function InlineThread({ comments, review, formOpen, onAdd, onClose }: Props) {
  return (
    <div className="space-y-2 border-y border-line bg-bg px-4 py-3 font-sans">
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
  );
}
