import type { CopyInput } from "~/features/copies/copy";
import { AddCopyButton } from "~/features/copies/components/AddCopyButton";
import { CopyOption } from "~/features/copies/components/CopyOption";

export function CopyPanel({
  post,
  copies,
}: {
  post: { id: string; pickedCopyId: string | null };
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
          No copy yet. Ask your AI for some, or write one by hand.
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
      <AddCopyButton postId={post.id} />
    </aside>
  );
}
