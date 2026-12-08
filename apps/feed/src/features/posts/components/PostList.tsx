import type { FeedPage } from "~/platform/router-types";
import { useEffect, useRef } from "react";
import { Button } from "@soroi/ui";
import { PostCard } from "~/features/posts/components/PostCard";
import { useYou } from "~/features/posts/components/use-you";

export function PostList({
  pages,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  filtered,
}: {
  pages: FeedPage[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
  filtered: boolean;
}) {
  const you = useYou();
  const end = useRef<HTMLDivElement>(null);
  const posts = pages.flatMap((page) =>
    page.posts.map((post) => ({ post, now: page.now })),
  );

  // Older posts load when the end of the list comes into view. The button does the same by hand.
  useEffect(() => {
    const target = end.current;
    if (!target || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "800px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (!posts.length)
    return (
      <div className="rounded-panel bg-surface/60 text-fg-muted px-6 py-14 text-center text-sm">
        {filtered
          ? "Nothing shared in this group yet. Paste a link above to start."
          : "Nothing shared yet. Paste a link or drop a meme above."}
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      {posts.map(({ post, now }) => (
        <PostCard key={post.id} post={post} now={now} you={you} />
      ))}
      <div ref={end} className="flex justify-center py-2">
        {hasNextPage ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {isFetchingNextPage ? "Loading older posts" : "Show older posts"}
          </Button>
        ) : (
          <span className="text-fg-subtle text-caption">
            That is everything.
          </span>
        )}
      </div>
    </div>
  );
}
