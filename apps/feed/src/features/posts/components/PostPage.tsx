import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { PostCard } from "~/features/posts/components/PostCard";
import { useYou } from "~/features/posts/components/use-you";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/p/$postId");

export function PostPage() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const you = useYou();
  const { postId } = route.useParams();
  const { data } = useSuspenseQuery(trpc.posts.get.queryOptions({ postId }));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          to="/"
          className="text-fg-muted hover:text-fg inline-flex items-center gap-1.5 self-start text-sm"
        >
          <ArrowLeft className="size-4" />
          Feed
        </Link>
        <PostCard
          post={data.post}
          now={data.now}
          you={you}
          expanded
          onDeleted={() => void navigate({ to: "/" })}
        />
      </div>
    </div>
  );
}
