import type { CopyInput } from "~/features/copies/copy";
import type { PostJob } from "~/features/posts/post-job";
import { CopyOption } from "~/features/copies/components/CopyOption";
import { MoreCopiesForm } from "~/features/copies/components/MoreCopiesForm";

export function CopyPanel({
  post,
  copies,
}: {
  post: { id: string; pickedCopyId: string | null; job: PostJob | null };
  copies: (CopyInput & { id: string })[];
}) {
  // Until someone picks, the first copy shows on the designs.
  const shownId = post.pickedCopyId ?? copies[0]?.id ?? null;
  return (
    <aside className="flex w-full shrink-0 flex-col gap-4 lg:sticky lg:top-20 lg:w-80">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Copy</h2>
        <span className="text-fg-subtle text-caption">
          Pick one. It shows on every design.
        </span>
      </div>
      {copies.length === 0 ? (
        <p className="text-fg-subtle text-sm">
          {post.job ? "The AI writes copy…" : "No copy yet."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2" role="radiogroup" aria-label="Copy">
          {copies.map((item) => (
            <li key={item.id}>
              <CopyOption
                postId={post.id}
                copy={item}
                picked={item.id === shownId}
              />
            </li>
          ))}
        </ul>
      )}
      <MoreCopiesForm postId={post.id} busy={Boolean(post.job)} />
    </aside>
  );
}
