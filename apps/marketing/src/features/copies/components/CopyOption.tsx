import type { CopyInput } from "~/features/copies/copy";
import { useState } from "react";
import { Button, cn } from "@soroi/ui";
import { Pencil } from "lucide-react";
import { CopyEditor } from "~/features/copies/components/CopyEditor";
import { usePick } from "~/features/posts/use-pick";

export function CopyOption({
  postId,
  copy,
  picked,
}: {
  postId: string;
  copy: CopyInput & { id: string };
  picked: boolean;
}) {
  const pick = usePick(postId);
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <CopyEditor
        postId={postId}
        copy={copy}
        onDone={() => setEditing(false)}
      />
    );
  return (
    <div
      className={cn(
        "rounded-control group relative border transition-colors",
        picked
          ? "border-accent bg-accent/5"
          : "border-line bg-surface hover:border-line-strong",
      )}
    >
      <button
        type="button"
        role="radio"
        aria-checked={picked}
        onClick={() => pick({ copyId: copy.id })}
        className="flex w-full cursor-pointer flex-col gap-1 p-3 pr-10 text-left"
      >
        {copy.kicker ? (
          <span className="text-fg-subtle text-2xs">{copy.kicker}</span>
        ) : null}
        <span className="text-sm leading-snug font-semibold whitespace-pre-line">
          {copy.headline}
        </span>
        {copy.body ? (
          <span className="text-fg-muted text-caption">{copy.body}</span>
        ) : null}
        {copy.points.length > 0 ? (
          <ol className="text-fg-muted text-caption list-decimal pl-4">
            {copy.points.map((point, i) => (
              <li key={i}>{point.title}</li>
            ))}
          </ol>
        ) : null}
        <span className="text-accent text-caption font-medium">
          {copy.cta} →
        </span>
      </button>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Edit copy"
        onClick={() => setEditing(true)}
        className="absolute top-1.5 right-1.5 opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
      >
        <Pencil className="size-3.5" />
      </Button>
    </div>
  );
}
