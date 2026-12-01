import { PageHeader, buttonVariants } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { PostCard } from "~/features/posts/components/PostCard";
import { usePostList } from "~/features/posts/use-post";

export function PostsPage() {
  const { data } = usePostList();
  const ready = data.posts.filter((row) => row.ready).length;
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 sm:px-10 sm:py-10">
      <PageHeader
        title="Posts"
        description={
          data.posts.length === 0
            ? null
            : `${data.posts.length} ${data.posts.length === 1 ? "post" : "posts"}, ${ready} ready to export.`
        }
        actions={
          <Link to="/new" className={buttonVariants({ variant: "primary" })}>
            <Plus />
            New post
          </Link>
        }
      />
      {data.posts.length === 0 ? (
        <div className="rounded-panel border-line-strong flex flex-col items-start gap-3 border border-dashed p-8">
          <p className="font-display text-lg font-medium tracking-tight">
            Make your first post
          </p>
          <p className="text-fg-muted max-w-prose text-sm">
            Describe what you promote. Then ask your AI agent, connected under
            Connect AI, to make four designs and four copies. Pick the best, ask
            for changes, then export every size for Instagram, Facebook and
            Google Ads in one zip.
          </p>
          <Link to="/new" className={buttonVariants({ variant: "primary" })}>
            <Plus />
            New post
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {data.posts.map((row) => (
            <li key={row.id}>
              <PostCard post={row} now={data.now} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
