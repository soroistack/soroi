import { NavTab } from "@soroi/ui";
import { Link, Outlet, useParams } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { DeletePostButton } from "~/features/posts/components/DeletePostButton";
import { PostLanguageSwitch } from "~/features/posts/components/PostLanguageSwitch";
import { usePost } from "~/features/posts/use-post";

export function PostLayout() {
  const { postId } = useParams({ from: "/_app/p/$postId" });
  const { data } = usePost(postId);
  const { post } = data;
  return (
    <div className="flex flex-1 flex-col">
      <div className="border-line bg-surface/60 border-b">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 pt-5 sm:px-8">
          <Link
            to="/"
            className="text-fg-subtle hover:text-fg text-caption flex w-fit items-center gap-1"
          >
            <ArrowLeft className="size-3.5" />
            Posts
          </Link>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="font-display text-title font-medium tracking-tight">
                {post.title}
              </h1>
              <p className="text-fg-muted text-caption flex flex-wrap items-center gap-x-3">
                {post.brand ? <span>{post.brand}</span> : null}
                {post.link ? (
                  <a
                    href={post.link}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-fg flex items-center gap-1"
                  >
                    {post.link.replace(/^https?:\/\//, "")}
                    <ExternalLink className="size-3" />
                  </a>
                ) : null}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <PostLanguageSwitch
                postId={post.id}
                languageId={post.languageId}
              />
              <DeletePostButton postId={post.id} />
            </div>
          </div>
          <nav className="flex gap-2">
            <NavTab to={`/p/${post.id}`} exact>
              Design
            </NavTab>
            <NavTab to={`/p/${post.id}/export`}>Sizes and export</NavTab>
            <NavTab to={`/p/${post.id}/publish`}>Publish</NavTab>
          </nav>
        </div>
      </div>
      <Outlet />
    </div>
  );
}
