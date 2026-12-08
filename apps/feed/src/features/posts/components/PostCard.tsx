import type { FeedPost } from "~/platform/router-types";
import { ConfirmButton } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { LinkCard } from "~/features/links/components/LinkCard";
import { PersonAvatar } from "~/features/members/components/PersonAvatar";
import { Comments } from "~/features/posts/components/Comments";
import { PostMedia } from "~/features/posts/components/PostMedia";
import { PostText } from "~/features/posts/components/PostText";
import { Reactions } from "~/features/posts/components/Reactions";
import { usePostCache } from "~/features/posts/components/use-post-cache";
import { ago } from "~/features/posts/times";
import { useTRPC } from "~/platform/trpc-client";

export function PostCard({
  post,
  now,
  you,
  expanded = false,
  onDeleted,
}: {
  post: FeedPost;
  now: Date;
  you: { id: string; name: string };
  expanded?: boolean;
  onDeleted?: () => void;
}) {
  const trpc = useTRPC();
  const cache = usePostCache();
  const remove = useMutation(
    trpc.posts.delete.mutationOptions({
      onSuccess: () => {
        toast.success("Post deleted.");
        onDeleted?.();
        cache.refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <article className="rounded-panel bg-surface flex flex-col gap-4 p-4 sm:p-5">
      <header className="flex items-center gap-3">
        <PersonAvatar person={post.author} className="size-9 text-xs" />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{post.author.name}</span>
          <span className="text-fg-subtle text-caption flex min-w-0 items-center gap-1.5">
            <Link
              to="/p/$postId"
              params={{ postId: post.id }}
              className="hover:text-fg shrink-0"
              title={post.createdAt.toISOString()}
            >
              {ago(post.createdAt, now)}
            </Link>
            {post.groups.length ? (
              <span className="truncate">
                in{" "}
                {post.groups.map((group, index) => (
                  <span key={group.id}>
                    {index ? ", " : ""}
                    <Link
                      to="/"
                      search={{ group: group.id }}
                      className="hover:text-fg"
                    >
                      {group.name}
                    </Link>
                  </span>
                ))}
              </span>
            ) : null}
          </span>
        </div>
        {post.isMine ? (
          <ConfirmButton
            variant="ghost"
            size="sm"
            aria-label="Delete post"
            disabled={remove.isPending}
            onConfirm={() => remove.mutate({ postId: post.id })}
            confirmLabel="Delete"
          >
            <Trash2 />
          </ConfirmButton>
        ) : null}
      </header>
      {post.text ? <PostText text={post.text} /> : null}
      {post.media ? <PostMedia media={post.media} /> : null}
      {post.link ? <LinkCard card={post.link} /> : null}
      <Reactions post={post} you={you.name} />
      <Comments post={post} now={now} you={you} expanded={expanded} />
    </article>
  );
}
