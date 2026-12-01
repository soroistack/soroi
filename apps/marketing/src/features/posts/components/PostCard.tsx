import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { Link } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { formatRelative } from "~/ui/format-relative";

type PostRow = inferRouterOutputs<AppRouter>["posts"]["list"]["posts"][number];

function statusText(post: PostRow) {
  if (post.request) return "Waiting for your AI";
  if (post.ready) return "Ready to export";
  if (post.designCount === 0) return "No designs yet";
  return "Pick a design and a copy";
}

export function PostCard({ post, now }: { post: PostRow; now: Date }) {
  return (
    <Link
      to="/p/$postId"
      params={{ postId: post.id }}
      className="group flex flex-col gap-3"
    >
      <div className="design-card rounded-panel bg-raised relative overflow-hidden transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
        {post.spec ? (
          <PostCanvas
            spec={post.spec}
            copy={post.copy}
            brand={post.brand}
            language={post.language}
            width={1080}
            height={1080}
          />
        ) : (
          <div className="text-fg-subtle flex aspect-square items-center justify-center gap-2 text-sm">
            {post.request ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : null}
            {post.request ? "Waiting for your AI" : "No designs yet"}
          </div>
        )}
      </div>
      <div className="flex items-start justify-between gap-3 px-0.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="group-hover:text-accent truncate font-medium transition-colors">
            {post.title}
          </span>
          <span className="text-fg-subtle text-caption flex items-center gap-1.5">
            <span
              aria-hidden
              className={
                post.ready
                  ? "bg-add size-1.5 rounded-full"
                  : "bg-fg-subtle/50 size-1.5 rounded-full"
              }
            />
            {statusText(post)}
          </span>
        </div>
        <span className="text-fg-subtle text-caption shrink-0 tabular-nums">
          {formatRelative(post.updatedAt, now)}
        </span>
      </div>
    </Link>
  );
}
