import { buttonVariants } from "@soroi/ui";
import { Link } from "@tanstack/react-router";

export function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-4 px-4 py-24">
      <p className="text-fg-subtle font-mono text-sm">404</p>
      <h1 className="font-display text-title font-medium tracking-tight">
        No such post
      </h1>
      <p className="text-fg-muted">
        The post was deleted, or the link is from another workspace.
      </p>
      <Link to="/" className={buttonVariants({ variant: "secondary" })}>
        All posts
      </Link>
    </div>
  );
}
