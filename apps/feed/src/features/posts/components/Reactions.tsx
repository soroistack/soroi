import type { FeedPost } from "~/platform/router-types";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { SmilePlus } from "lucide-react";
import { toast } from "sonner";
import { usePostCache } from "~/features/posts/components/use-post-cache";
import { REACTION_CHOICES } from "~/features/posts/reactions";
import { useTRPC } from "~/platform/trpc-client";

type Emoji = (typeof REACTION_CHOICES)[number];

function toggled(post: FeedPost, emoji: Emoji, you: string): FeedPost {
  const found = post.reactions.find((item) => item.emoji === emoji);
  const others = post.reactions.filter((item) => item.emoji !== emoji);
  const next = found
    ? found.mine
      ? {
          ...found,
          mine: false,
          count: found.count - 1,
          names: found.names.filter((name) => name !== you),
        }
      : {
          ...found,
          mine: true,
          count: found.count + 1,
          names: [...found.names, you],
        }
    : { emoji, mine: true, count: 1, names: [you] };
  const reactions = next.count ? [...others, next] : others;
  return {
    ...post,
    reactions: REACTION_CHOICES.flatMap((choice) =>
      reactions.filter((item) => item.emoji === choice),
    ),
  };
}

export function Reactions({ post, you }: { post: FeedPost; you: string }) {
  const trpc = useTRPC();
  const cache = usePostCache();
  const [picking, setPicking] = useState(false);
  const react = useMutation(
    trpc.posts.react.mutationOptions({
      onMutate: ({ emoji }) =>
        cache.patch(post.id, (item) => toggled(item, emoji, you)),
      onError: (error) => toast.error(error.message),
      onSettled: () => cache.refresh(),
    }),
  );
  const give = (emoji: Emoji) => {
    setPicking(false);
    react.mutate({ postId: post.id, emoji });
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {post.reactions.map((item) => (
        <button
          key={item.emoji}
          type="button"
          title={item.names.join(", ")}
          aria-pressed={item.mine}
          onClick={() => give(item.emoji)}
          className={cn(
            "rounded-control flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-sm tabular-nums transition-colors",
            item.mine
              ? "bg-accent/18 text-fg hover:bg-accent/25"
              : "bg-raised/70 text-fg-muted hover:bg-raised",
          )}
        >
          <span className="text-base leading-none">{item.emoji}</span>
          {item.count}
        </button>
      ))}
      {picking ? (
        <div className="rounded-control bg-raised flex h-8 items-center px-1">
          {REACTION_CHOICES.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`React with ${emoji}`}
              onClick={() => give(emoji)}
              className="rounded-chip hover:bg-surface grid size-7 cursor-pointer place-items-center text-base transition-transform hover:scale-115"
            >
              {emoji}
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button"
          aria-label="Add a reaction"
          onClick={() => setPicking(true)}
          className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center transition-colors"
        >
          <SmilePlus className="size-4" />
        </button>
      )}
    </div>
  );
}
