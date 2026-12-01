import type { PostJob } from "~/features/posts/post-job";
import { LoaderCircle, TriangleAlert } from "lucide-react";

const WORKING: Record<PostJob, string> = {
  designs:
    "The AI makes 4 designs and 4 copies. This takes about half a minute.",
  iterate: "The AI makes 3 variants of the picked design.",
  copies: "The AI writes 3 more copies.",
};

export function JobNotice({
  post,
}: {
  post: { job: PostJob | null; jobError: string | null };
}) {
  if (post.job) {
    return (
      <p
        role="status"
        className="text-fg-muted flex items-center gap-2 text-sm"
      >
        <LoaderCircle className="text-accent size-4 animate-spin" />
        {WORKING[post.job]}
      </p>
    );
  }
  if (post.jobError) {
    return (
      <p role="alert" className="text-danger flex items-center gap-2 text-sm">
        <TriangleAlert className="size-4" />
        {post.jobError}
      </p>
    );
  }
  return null;
}
