import type { FeedPost } from "~/platform/router-types";
import { useState } from "react";
import { inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { X } from "lucide-react";
import { toast } from "sonner";
import { PersonAvatar } from "~/features/members/components/PersonAvatar";
import { usePostCache } from "~/features/posts/components/use-post-cache";
import { ago } from "~/features/posts/times";
import { useTRPC } from "~/platform/trpc-client";

const SHOWN = 3;

export function Comments({
  post,
  now,
  you,
  expanded = false,
}: {
  post: FeedPost;
  now: Date;
  you: { id: string; name: string };
  expanded?: boolean;
}) {
  const trpc = useTRPC();
  const cache = usePostCache();
  const [all, setAll] = useState(expanded);
  const [text, setText] = useState("");
  const add = useMutation(
    trpc.posts.comment.mutationOptions({
      onMutate: ({ text: value }) => {
        setText("");
        cache.patch(post.id, (item) => ({
          ...item,
          comments: [
            ...item.comments,
            {
              id: `new-${Date.now()}`,
              text: value.trim(),
              createdAt: now,
              author: you,
              isMine: true,
            },
          ],
        }));
      },
      onError: (error, input) => {
        setText(input.text);
        toast.error(error.message);
      },
      onSettled: () => cache.refresh(),
    }),
  );
  const remove = useMutation(
    trpc.posts.deleteComment.mutationOptions({
      onMutate: ({ commentId }) =>
        cache.patch(post.id, (item) => ({
          ...item,
          comments: item.comments.filter((row) => row.id !== commentId),
        })),
      onError: (error) => toast.error(error.message),
      onSettled: () => cache.refresh(),
    }),
  );
  const hidden = all ? 0 : Math.max(0, post.comments.length - SHOWN);
  const shown = post.comments.slice(hidden);

  return (
    <div className="flex flex-col gap-3">
      {hidden ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="text-fg-muted hover:text-fg cursor-pointer self-start text-sm"
        >
          Show {hidden} earlier comment{hidden === 1 ? "" : "s"}
        </button>
      ) : null}
      {shown.map((item) => (
        <div key={item.id} className="group flex gap-2.5">
          <PersonAvatar person={item.author} className="mt-0.5 size-6" />
          <div className="min-w-0 flex-1 text-sm">
            <span className="font-medium">{item.author.name}</span>
            <span className="text-fg-subtle text-caption ml-2">
              {ago(item.createdAt, now)}
            </span>
            <p className="break-words whitespace-pre-wrap">{item.text}</p>
          </div>
          {item.isMine || post.isMine ? (
            <button
              type="button"
              aria-label="Delete comment"
              disabled={item.id.startsWith("new-")}
              onClick={() => remove.mutate({ commentId: item.id })}
              className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-6 shrink-0 cursor-pointer place-items-center opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
      ))}
      <form
        className="flex gap-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim()) add.mutate({ postId: post.id, text });
        }}
      >
        <PersonAvatar person={you} className="mt-1 size-6" />
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Write a comment"
          aria-label="Write a comment"
          maxLength={1000}
          className={`${inputClasses} h-8 border-transparent`}
        />
      </form>
    </div>
  );
}
